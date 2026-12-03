import { getTileImageSize } from "@/lib/tileImageFraming";
import { getFacultyBackground } from "@/lib/facultyBackground";
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useAdminStatus } from "@/hooks/useAdminStatus";
import { useFaculties, type Faculty } from "@/hooks/useFaculties";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Building, Edit, Plus, Trash2, Eye, EyeOff, ArrowUp, ArrowDown } from "lucide-react";
import { toast } from "sonner";
import { AdminShell } from "@/components/AdminShell";
import { LoadingState } from "@/components/LoadingState";
import { TileImageUpload } from "@/components/TileImageUpload";

export default function AdminFaculties() {
  const navigate = useNavigate();
  const { loading: authLoading } = useAuth();
  const { isAdmin, loading: adminLoading } = useAdminStatus();
  const { faculties, loading: facultiesLoading, refresh } = useFaculties({ includeHidden: true });

  const [orderDraft, setOrderDraft] = useState<Faculty[] | null>(null);
  const [savingOrder, setSavingOrder] = useState(false);

  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [newFaculty, setNewFaculty] = useState({
    name: "",
    icon: "",
    color: "",
    backgroundImageUrl: "",
    backgroundOverlayOpacity: 50,
  });
  const [creating, setCreating] = useState(false);

  const [editingFaculty, setEditingFaculty] = useState<any | null>(null);
  const [saving, setSaving] = useState(false);

  const [deletingFaculty, setDeletingFaculty] = useState<any | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!authLoading && !adminLoading && !isAdmin) {
      toast.error("Access denied.");
      navigate("/dashboard");
    }
  }, [isAdmin, authLoading, adminLoading, navigate]);

  const generateSlug = (name: string) =>
    name
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, "")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .trim();

  const handleCreate = async () => {
    if (!newFaculty.name.trim()) {
      toast.error("Faculty name is required");
      return;
    }
    setCreating(true);
    try {
      const maxOrder = faculties.reduce(
        (max, f) => Math.max(max, f.display_order || 0),
        0,
      );
      const { error } = await supabase.from("faculties" as any).insert({
        name: newFaculty.name.trim(),
        slug: generateSlug(newFaculty.name),
        icon: newFaculty.icon.trim() || null,
        color: newFaculty.color.trim() || null,
        background_image_url: newFaculty.backgroundImageUrl || null,
        background_overlay_opacity: newFaculty.backgroundOverlayOpacity,
        display_order: maxOrder + 1,
      } as any);
      if (error) throw error;
      toast.success("Faculty created");
      setShowCreateDialog(false);
      setNewFaculty({ name: "", icon: "", color: "", backgroundImageUrl: "", backgroundOverlayOpacity: 50 });
      refresh();
    } catch (err: any) {
      toast.error(err.message || "Failed to create faculty");
    } finally {
      setCreating(false);
    }
  };

  const handleSave = async () => {
    if (!editingFaculty) return;
    setSaving(true);
    try {
      const { error } = await supabase
        .from("faculties" as any)
        .update({
          name: editingFaculty.name.trim(),
          icon: editingFaculty.icon?.trim() || null,
          color: editingFaculty.color?.trim() || null,
          background_image_url: editingFaculty.backgroundImageUrl ||
            (getFacultyBackground({ name: editingFaculty.name }) ? "" : null),
          background_overlay_opacity: editingFaculty.backgroundOverlayOpacity,
          is_visible: editingFaculty.is_visible,
        } as any)
        .eq("id", editingFaculty.id);
      if (error) throw error;
      toast.success("Faculty updated");
      setEditingFaculty(null);
      refresh();
    } catch (err: any) {
      toast.error(err.message || "Failed to update");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingFaculty) return;
    setDeleting(true);
    try {
      const { error } = await supabase
        .from("faculties" as any)
        .delete()
        .eq("id", deletingFaculty.id);
      if (error) throw error;
      toast.success("Faculty deleted");
      setDeletingFaculty(null);
      refresh();
    } catch (err: any) {
      toast.error(err.message || "Failed to delete");
    } finally {
      setDeleting(false);
    }
  };

  const handleToggleVisibility = async (faculty: any) => {
    try {
      const { error } = await supabase
        .from("faculties" as any)
        .update({ is_visible: !faculty.is_visible } as any)
        .eq("id", faculty.id);
      if (error) throw error;
      toast.success(faculty.is_visible ? "Faculty hidden" : "Faculty visible");
      refresh();
    } catch (err: any) {
      toast.error(err.message || "Failed to update");
    }
  };

  const moveFaculty = (index: number, offset: -1 | 1) => {
    setOrderDraft((current) => {
      const destination = index + offset;
      if (!current || destination < 0 || destination >= current.length) return current;
      const next = [...current];
      const [faculty] = next.splice(index, 1);
      next.splice(destination, 0, faculty);
      return next;
    });
  };

  const saveOrder = async () => {
    if (!orderDraft || savingOrder) return;
    setSavingOrder(true);
    try {
      const { error } = await supabase.rpc("admin_set_faculty_order", {
        _ordered_ids: orderDraft.map((faculty) => faculty.id),
      });
      if (error) throw error;
      await refresh();
      setOrderDraft(null);
      toast.success("Faculty order saved");
    } catch (error) {
      console.error("Could not save faculty order", error);
      toast.error("Could not save the order. If the faculty list changed, cancel and try again.");
    } finally {
      setSavingOrder(false);
    }
  };

  if (authLoading || adminLoading || !isAdmin) {
    return <LoadingState message="Verifying access..." />;
  }

  return (
    <AdminShell
      title="Faculty Management"
      subtitle="Create, edit, and manage faculties"
      icon={<Building className="h-6 w-6 text-primary" />}
    >
      <div className="container mx-auto px-4 py-6 md:py-8 space-y-6">
        <div className="flex flex-wrap justify-center gap-2">
          {orderDraft ? (
            <>
              <Button variant="outline" disabled={savingOrder} onClick={() => { setOrderDraft(null); void refresh(); }}>Cancel</Button>
              <Button disabled={savingOrder} onClick={saveOrder}>{savingOrder ? "Saving…" : "Save order"}</Button>
            </>
          ) : (
            <>
              <Button onClick={() => setShowCreateDialog(true)} className="gap-2">
                <Plus className="h-4 w-4" />
                Create Faculty
              </Button>
              <Button variant="outline" disabled={facultiesLoading || faculties.length < 2} onClick={() => setOrderDraft([...faculties])}>
                Reorder faculties
              </Button>
            </>
          )}
        </div>

        {facultiesLoading ? (
          <div className="text-center py-12">
            <div className="w-10 h-10 border-2 border-primary/20 border-t-primary rounded-full animate-spin mx-auto mb-3" />
            <p className="text-sm text-muted-foreground">
              Loading faculties...
            </p>
          </div>
        ) : faculties.length === 0 ? (
          <Card className="text-center py-12">
            <CardContent>
              <Building className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <p className="text-muted-foreground">No faculties found</p>
            </CardContent>
          </Card>
        ) : (
          <div className="max-w-2xl mx-auto space-y-3">
            {(orderDraft ?? faculties).map((faculty, index) => {
              const backgroundImage = getFacultyBackground(faculty);
              const icon = faculty.icon?.trim();
              return (
                <Card
                  key={faculty.id}
                  className={`overflow-hidden ${!faculty.is_visible ? "opacity-60" : ""}`}
                >
                  <div className="p-4 flex items-center gap-4">
                    {(icon || backgroundImage) && (
                      <div
                        className="relative w-12 h-12 rounded-lg bg-primary/10 bg-cover bg-center bg-no-repeat flex items-center justify-center text-2xl shrink-0 overflow-hidden"
                        style={{
                          backgroundImage: backgroundImage
                            ? `url(${backgroundImage})`
                            : undefined,
                          backgroundSize: getTileImageSize(backgroundImage),
                        }}
                      >
                        {backgroundImage && (
                          <div
                            className="absolute inset-0 pointer-events-none"
                            style={{
                              backgroundColor: faculty.color || "#000000",
                              opacity: (faculty.background_overlay_opacity ?? 50) / 100,
                            }}
                          />
                        )}
                        <span className="relative">{icon}</span>
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold">{faculty.name}</h3>
                      <p className="text-xs text-muted-foreground">
                        {faculty.department_count} departments · slug:{" "}
                        {faculty.slug}
                      </p>
                    </div>
                    {orderDraft ? (
                      <div className="flex items-center gap-2">
                        <Button variant="outline" size="icon" aria-label={`Move ${faculty.name} up`}
                          disabled={savingOrder || index === 0} onClick={() => moveFaculty(index, -1)}>
                          <ArrowUp className="h-4 w-4" />
                        </Button>
                        <Button variant="outline" size="icon" aria-label={`Move ${faculty.name} down`}
                          disabled={savingOrder || index === orderDraft.length - 1} onClick={() => moveFaculty(index, 1)}>
                          <ArrowDown className="h-4 w-4" />
                        </Button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="icon"
                          onClick={() => handleToggleVisibility(faculty)}
                        >
                          {faculty.is_visible ? (
                            <Eye className="h-4 w-4" />
                          ) : (
                            <EyeOff className="h-4 w-4" />
                          )}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setEditingFaculty({
                              id: faculty.id,
                              name: faculty.name,
                              icon: faculty.icon || "",
                              color: faculty.color || "",
                              is_visible: faculty.is_visible,
                              backgroundImageUrl: backgroundImage || "",
                              backgroundOverlayOpacity:
                                faculty.background_overlay_opacity ?? 50,
                            })
                          }
                          className="gap-1.5"
                        >
                          <Edit className="h-3.5 w-3.5" />
                          Edit
                        </Button>
                        <Button
                          variant="outline"
                          size="icon"
                          onClick={() => setDeletingFaculty(faculty)}
                          className="text-destructive hover:text-destructive hover:bg-destructive/10"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Create Dialog */}
      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Create Faculty</DialogTitle>
            <DialogDescription>
              Add a new faculty grouping for departments.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {(newFaculty.backgroundImageUrl || newFaculty.name) && (
              <div
                className="p-4 rounded-xl relative overflow-hidden min-h-[72px] bg-cover bg-center bg-no-repeat border border-border"
                style={{
                  backgroundImage: newFaculty.backgroundImageUrl ? `url(${newFaculty.backgroundImageUrl})` : undefined,
                  backgroundSize: getTileImageSize(newFaculty.backgroundImageUrl),
                  backgroundPosition: newFaculty.backgroundImageUrl ? "center" : undefined,
                }}
              >
                {newFaculty.backgroundImageUrl && (
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      backgroundColor: newFaculty.color || "#000000",
                      opacity: newFaculty.backgroundOverlayOpacity / 100,
                    }}
                  />
                )}
                <div className="relative flex items-center gap-3">
                  {newFaculty.icon.trim() && !newFaculty.backgroundImageUrl && (
                    <span className="text-2xl">{newFaculty.icon.trim()}</span>
                  )}
                  <h4 className={`font-semibold ${newFaculty.backgroundImageUrl ? "text-white" : ""}`}>
                    {newFaculty.name || "Faculty Name"}
                  </h4>
                </div>
              </div>
            )}
            <div className="space-y-2">
              <Label>Name *</Label>
              <Input
                value={newFaculty.name}
                onChange={(e) =>
                  setNewFaculty({ ...newFaculty, name: e.target.value })
                }
                placeholder="e.g. Faculty of Engineering"
              />
            </div>
            <div className="space-y-2">
              <Label>Icon (emoji) — optional</Label>
              <Input
                value={newFaculty.icon}
                onChange={(e) =>
                  setNewFaculty({ ...newFaculty, icon: e.target.value })
                }
                placeholder="e.g. 🏗️"
              />
              <p className="text-xs text-muted-foreground">
                Only used when no background image is set.
              </p>
            </div>
            <div className="space-y-2">
              <Label>Color</Label>
              <Input
                value={newFaculty.color}
                onChange={(e) =>
                  setNewFaculty({ ...newFaculty, color: e.target.value })
                }
                placeholder="e.g. blue"
              />
            </div>
            <TileImageUpload
              kind="faculty"
              value={newFaculty.backgroundImageUrl}
              onChange={(url) =>
                setNewFaculty({
                  ...newFaculty,
                  backgroundImageUrl: url || "",
                })
              }
            />
            {newFaculty.backgroundImageUrl && (
              <div className="space-y-2">
                <Label>
                  Color overlay strength
                  <span className="text-xs text-muted-foreground ml-2">
                    0% = pure image &nbsp;·&nbsp; 100% = pure color
                  </span>
                </Label>
                <div className="flex items-center gap-3">
                  <Slider
                    value={[newFaculty.backgroundOverlayOpacity]}
                    min={0}
                    max={100}
                    step={1}
                    onValueChange={([next]) =>
                      setNewFaculty({ ...newFaculty, backgroundOverlayOpacity: next })
                    }
                    className="flex-1"
                  />
                  <span className="w-10 text-right text-sm tabular-nums text-muted-foreground">
                    {newFaculty.backgroundOverlayOpacity}%
                  </span>
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowCreateDialog(false)}
            >
              Cancel
            </Button>
            <Button onClick={handleCreate} disabled={creating}>
              {creating ? "Creating..." : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog
        open={!!editingFaculty}
        onOpenChange={() => setEditingFaculty(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Faculty</DialogTitle>
          </DialogHeader>
          {editingFaculty && (
            <div className="space-y-4 py-2">
              {(editingFaculty.backgroundImageUrl || editingFaculty.name) && (
                <div
                  className="p-4 rounded-xl relative overflow-hidden min-h-[72px] bg-cover bg-center bg-no-repeat border border-border"
                  style={{
                    backgroundImage: editingFaculty.backgroundImageUrl
                      ? `url(${editingFaculty.backgroundImageUrl})`
                      : undefined,
                    backgroundSize: getTileImageSize(editingFaculty.backgroundImageUrl),
                    backgroundPosition: editingFaculty.backgroundImageUrl ? "center" : undefined,
                  }}
                >
                  {editingFaculty.backgroundImageUrl && (
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        backgroundColor: editingFaculty.color || "#000000",
                        opacity: editingFaculty.backgroundOverlayOpacity / 100,
                      }}
                    />
                  )}
                  <div className="relative flex items-center gap-3">
                    {editingFaculty.icon?.trim() && !editingFaculty.backgroundImageUrl && (
                      <span className="text-2xl">{editingFaculty.icon.trim()}</span>
                    )}
                    <h4 className={`font-semibold ${editingFaculty.backgroundImageUrl ? "text-white" : ""}`}>
                      {editingFaculty.name || "Faculty Name"}
                    </h4>
                  </div>
                </div>
              )}
              <div className="space-y-2">
                <Label>Name</Label>
                <Input
                  value={editingFaculty.name}
                  onChange={(e) =>
                    setEditingFaculty({
                      ...editingFaculty,
                      name: e.target.value,
                    })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>Icon (emoji) — optional</Label>
                <Input
                  value={editingFaculty.icon}
                  onChange={(e) =>
                    setEditingFaculty({
                      ...editingFaculty,
                      icon: e.target.value,
                    })
                  }
                />
                <p className="text-xs text-muted-foreground">
                  Only used when no background image is set.
                </p>
              </div>
              <div className="space-y-2">
                <Label>Color</Label>
                <Input
                  value={editingFaculty.color}
                  onChange={(e) =>
                    setEditingFaculty({
                      ...editingFaculty,
                      color: e.target.value,
                    })
                  }
                />
              </div>
              <TileImageUpload
                kind="faculty"
                value={editingFaculty.backgroundImageUrl}
                onSaveCrop={async (url) => {
                  const { error } = await supabase
                    .from("faculties")
                    .update({ background_image_url: url })
                    .eq("id", editingFaculty.id)
                    .select("id")
                    .single();
                  if (error) throw error;
                  void refresh();
                }}
                onChange={(url) => setEditingFaculty((current: typeof editingFaculty) =>
                  current?.id === editingFaculty.id
                    ? { ...current, backgroundImageUrl: url || "" }
                    : current
                )}
              />
              {editingFaculty.backgroundImageUrl && (
                <div className="space-y-2">
                  <Label>
                    Color overlay strength
                    <span className="text-xs text-muted-foreground ml-2">
                      0% = pure image &nbsp;·&nbsp; 100% = pure color
                    </span>
                  </Label>
                  <div className="flex items-center gap-3">
                    <Slider
                      value={[editingFaculty.backgroundOverlayOpacity]}
                      min={0}
                      max={100}
                      step={1}
                      onValueChange={([next]) =>
                        setEditingFaculty({ ...editingFaculty, backgroundOverlayOpacity: next })
                      }
                      className="flex-1"
                    />
                    <span className="w-10 text-right text-sm tabular-nums text-muted-foreground">
                      {editingFaculty.backgroundOverlayOpacity}%
                    </span>
                  </div>
                </div>
              )}
              <div className="flex items-center gap-2">
                <Switch
                  checked={editingFaculty.is_visible}
                  onCheckedChange={(v) =>
                    setEditingFaculty({ ...editingFaculty, is_visible: v })
                  }
                />
                <Label>Visible to users</Label>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingFaculty(null)}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? "Saving..." : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Dialog */}
      <AlertDialog
        open={!!deletingFaculty}
        onOpenChange={() => setDeletingFaculty(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Faculty</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{deletingFaculty?.name}"?
              Departments under this faculty will be unlinked but not deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminShell>
  );
}
