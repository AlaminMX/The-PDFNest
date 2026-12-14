export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "13.0.5"
  }
  public: {
    Tables: {
      admin_banners: {
        Row: {
          banner_type: string
          created_at: string | null
          end_date: string | null
          gradient_from: string | null
          gradient_to: string | null
          id: string
          is_active: boolean | null
          link_text: string | null
          link_url: string | null
          message: string
          show_on_profile: boolean | null
          show_profile_dot: boolean | null
          start_date: string | null
          title: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          banner_type: string
          created_at?: string | null
          end_date?: string | null
          gradient_from?: string | null
          gradient_to?: string | null
          id?: string
          is_active?: boolean | null
          link_text?: string | null
          link_url?: string | null
          message: string
          show_on_profile?: boolean | null
          show_profile_dot?: boolean | null
          start_date?: string | null
          title: string
          updated_at?: string | null
        }
        Update: {
          banner_type?: string
          created_at?: string | null
          end_date?: string | null
          gradient_from?: string | null
          gradient_to?: string | null
          id?: string
          is_active?: boolean | null
          link_text?: string | null
          link_url?: string | null
          message?: string
          show_on_profile?: boolean | null
          show_profile_dot?: boolean | null
          start_date?: string | null
          title?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          key: string
          updated_at: string
          value: string
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value?: string
        }
        Update: {
          key?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      catalog_contributions: {
        Row: {
          courses: NonNullable<Json>
          created_at: string
          department_id: string | null
          department_name: string | null
          faculty_id: string | null
          id: string
          level: number
          reviewed_at: string | null
          reviewed_by: string | null
          semester: string
          status: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          courses: NonNullable<Json>
          created_at?: string
          department_id?: string | null
          department_name?: string | null
          faculty_id?: string | null
          id?: string
          level: number
          reviewed_at?: string | null
          reviewed_by?: string | null
          semester: string
          status?: string
          user_id?: string | null
        }
        Update: {
          courses?: NonNullable<Json>
          created_at?: string
          department_id?: string | null
          department_name?: string | null
          faculty_id?: string | null
          id?: string
          level?: number
          reviewed_at?: string | null
          reviewed_by?: string | null
          semester?: string
          status?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "catalog_contributions_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "catalog_contributions_faculty_id_fkey"
            columns: ["faculty_id"]
            isOneToOne: false
            referencedRelation: "faculties"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          color: string
          created_at: string | null
          id: string
          name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          color: string
          created_at?: string | null
          id?: string
          name: string
          user_id: string
        }
        Update: {
          color?: string
          created_at?: string | null
          id?: string
          name?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "monthly_contributor_leaderboard"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "categories_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "categories_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_rep_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      community_uploads: {
        Row: {
          course_id: string | null
          created_at: string | null
          department_id: string | null
          description: string | null
          faculty_id: string | null
          file_hash: string | null
          file_path: string
          file_size: number
          id: string
          level: number
          material_type: string
          original_file_name: string
          pq_course_id: string | null
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          semester: string
          status: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          course_id?: string | null
          created_at?: string | null
          department_id?: string | null
          description?: string | null
          faculty_id?: string | null
          file_hash?: string | null
          file_path: string
          file_size?: number
          id?: string
          level?: number
          material_type?: string
          original_file_name: string
          pq_course_id?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          semester?: string
          status?: string
          title: string
          user_id: string
        }
        Update: {
          course_id?: string | null
          created_at?: string | null
          department_id?: string | null
          description?: string | null
          faculty_id?: string | null
          file_hash?: string | null
          file_path?: string
          file_size?: number
          id?: string
          level?: number
          material_type?: string
          original_file_name?: string
          pq_course_id?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          semester?: string
          status?: string
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_uploads_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_uploads_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses_with_note_counts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_uploads_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_uploads_faculty_id_fkey"
            columns: ["faculty_id"]
            isOneToOne: false
            referencedRelation: "faculties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_uploads_pq_course_id_fkey"
            columns: ["pq_course_id"]
            isOneToOne: false
            referencedRelation: "pq_courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_uploads_pq_course_id_fkey"
            columns: ["pq_course_id"]
            isOneToOne: false
            referencedRelation: "pq_courses_with_counts"
            referencedColumns: ["id"]
          },
        ]
      }
      contributor_badges: {
        Row: {
          badge_type: string
          earned_at: string | null
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          badge_type: string
          earned_at?: string | null
          id?: string
          user_id: string
        }
        Update: {
          badge_type?: string
          earned_at?: string | null
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      contributor_points: {
        Row: {
          approved_count: number
          id: string
          pending_count: number
          rejected_count: number
          total_points: number
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approved_count?: number
          id?: string
          pending_count?: number
          rejected_count?: number
          total_points?: number
          updated_at?: string | null
          user_id: string
        }
        Update: {
          approved_count?: number
          id?: string
          pending_count?: number
          rejected_count?: number
          total_points?: number
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      course_timetable_slots: {
        Row: {
          course_id: string
          created_at: string
          day_of_week: string
          end_time: string
          id: string
          start_time: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          course_id: string
          created_at?: string
          day_of_week: string
          end_time: string
          id?: string
          start_time: string
          updated_at?: string
        }
        Update: {
          course_id?: string
          created_at?: string
          day_of_week?: string
          end_time?: string
          id?: string
          start_time?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_timetable_slots_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "course_timetable_slots_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses_with_note_counts"
            referencedColumns: ["id"]
          },
        ]
      }
      courses: {
        Row: {
          code: string
          created_at: string | null
          credit_units: number
          department_id: string
          id: string
          level: number
          name: string
          semester: string
          status: string
          suggested_by: string | null
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string | null
          credit_units?: number
          department_id: string
          id?: string
          level?: number
          name: string
          semester?: string
          status?: string
          suggested_by?: string | null
        }
        Update: {
          code?: string
          created_at?: string | null
          credit_units?: number
          department_id?: string
          id?: string
          level?: number
          name?: string
          semester?: string
          status?: string
          suggested_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "courses_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
        ]
      }
      department_categories: {
        Row: {
          created_at: string | null
          display_order: number | null
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          display_order?: number | null
          id?: string
          name: string
        }
        Update: {
          created_at?: string | null
          display_order?: number | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      departments: {
        Row: {
          allowed_levels: number[] | null
          background_image_url: string | null
          background_overlay_opacity: number
          category_id: string | null
          color: string | null
          created_at: string | null
          display_order: number | null
          faculty_id: string | null
          icon: string | null
          id: string
          is_visible: boolean
          name: string
          slug: string
        }
        ComputedFields: never
        Insert: {
          allowed_levels?: number[] | null
          background_image_url?: string | null
          background_overlay_opacity?: number
          category_id?: string | null
          color?: string | null
          created_at?: string | null
          display_order?: number | null
          faculty_id?: string | null
          icon?: string | null
          id?: string
          is_visible?: boolean
          name: string
          slug: string
        }
        Update: {
          allowed_levels?: number[] | null
          background_image_url?: string | null
          background_overlay_opacity?: number
          category_id?: string | null
          color?: string | null
          created_at?: string | null
          display_order?: number | null
          faculty_id?: string | null
          icon?: string | null
          id?: string
          is_visible?: boolean
          name?: string
          slug?: string
        }
        Relationships: [
          {
            foreignKeyName: "departments_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "department_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "departments_faculty_id_fkey"
            columns: ["faculty_id"]
            isOneToOne: false
            referencedRelation: "faculties"
            referencedColumns: ["id"]
          },
        ]
      }
      faculties: {
        Row: {
          background_image_url: string | null
          background_overlay_opacity: number
          color: string | null
          created_at: string | null
          display_order: number | null
          icon: string | null
          id: string
          is_visible: boolean
          name: string
          slug: string
        }
        ComputedFields: never
        Insert: {
          background_image_url?: string | null
          background_overlay_opacity?: number
          color?: string | null
          created_at?: string | null
          display_order?: number | null
          icon?: string | null
          id?: string
          is_visible?: boolean
          name: string
          slug: string
        }
        Update: {
          background_image_url?: string | null
          background_overlay_opacity?: number
          color?: string | null
          created_at?: string | null
          display_order?: number | null
          icon?: string | null
          id?: string
          is_visible?: boolean
          name?: string
          slug?: string
        }
        Relationships: []
      }
      final_year_projects: {
        Row: {
          abstract: string | null
          author_name: string
          created_at: string
          department_id: string | null
          faculty_id: string | null
          file_path: string
          file_size: number
          id: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          supervisor_name: string | null
          title: string
          updated_at: string
          user_id: string
          year: number | null
        }
        ComputedFields: never
        Insert: {
          abstract?: string | null
          author_name: string
          created_at?: string
          department_id?: string | null
          faculty_id?: string | null
          file_path: string
          file_size?: number
          id?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          supervisor_name?: string | null
          title: string
          updated_at?: string
          user_id: string
          year?: number | null
        }
        Update: {
          abstract?: string | null
          author_name?: string
          created_at?: string
          department_id?: string | null
          faculty_id?: string | null
          file_path?: string
          file_size?: number
          id?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          supervisor_name?: string | null
          title?: string
          updated_at?: string
          user_id?: string
          year?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "final_year_projects_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "final_year_projects_faculty_id_fkey"
            columns: ["faculty_id"]
            isOneToOne: false
            referencedRelation: "faculties"
            referencedColumns: ["id"]
          },
        ]
      }
      lecture_notes: {
        Row: {
          course_id: string
          created_at: string | null
          file_path: string
          file_size: number
          id: string
          level: number | null
          material_type: string
          title: string
          uploaded_by: string
          uploaded_by_display: string
          views: number | null
        }
        ComputedFields: never
        Insert: {
          course_id: string
          created_at?: string | null
          file_path: string
          file_size: number
          id?: string
          level?: number | null
          material_type?: string
          title: string
          uploaded_by: string
          uploaded_by_display: string
          views?: number | null
        }
        Update: {
          course_id?: string
          created_at?: string | null
          file_path?: string
          file_size?: number
          id?: string
          level?: number | null
          material_type?: string
          title?: string
          uploaded_by?: string
          uploaded_by_display?: string
          views?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "lecture_notes_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lecture_notes_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses_with_note_counts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lecture_notes_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "monthly_contributor_leaderboard"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "lecture_notes_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lecture_notes_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "public_rep_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      past_questions: {
        Row: {
          created_at: string | null
          file_path: string
          file_size: number
          id: string
          level: number | null
          material_type: string | null
          pq_course_id: string
          title: string
          uploaded_by: string
          uploaded_by_display: string
          views: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          file_path: string
          file_size?: number
          id?: string
          level?: number | null
          material_type?: string | null
          pq_course_id: string
          title: string
          uploaded_by: string
          uploaded_by_display: string
          views?: number | null
        }
        Update: {
          created_at?: string | null
          file_path?: string
          file_size?: number
          id?: string
          level?: number | null
          material_type?: string | null
          pq_course_id?: string
          title?: string
          uploaded_by?: string
          uploaded_by_display?: string
          views?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "past_questions_pq_course_id_fkey"
            columns: ["pq_course_id"]
            isOneToOne: false
            referencedRelation: "pq_courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "past_questions_pq_course_id_fkey"
            columns: ["pq_course_id"]
            isOneToOne: false
            referencedRelation: "pq_courses_with_counts"
            referencedColumns: ["id"]
          },
        ]
      }
      pdf_conversations: {
        Row: {
          id: string
          messages: NonNullable<Json>
          pdf_file_id: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          messages?: NonNullable<Json>
          pdf_file_id: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          id?: string
          messages?: NonNullable<Json>
          pdf_file_id?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdf_conversations_pdf_file_id_fkey"
            columns: ["pdf_file_id"]
            isOneToOne: false
            referencedRelation: "pdf_files"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdf_conversations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "monthly_contributor_leaderboard"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "pdf_conversations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdf_conversations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_rep_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pdf_files: {
        Row: {
          category_id: string | null
          created_at: string | null
          file_name: string
          file_size: number
          id: string
          is_favorite: boolean
          name: string
          storage_path: string
          thumbnail_url: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          created_at?: string | null
          file_name: string
          file_size: number
          id?: string
          is_favorite?: boolean
          name: string
          storage_path: string
          thumbnail_url?: string | null
          user_id: string
        }
        Update: {
          category_id?: string | null
          created_at?: string | null
          file_name?: string
          file_size?: number
          id?: string
          is_favorite?: boolean
          name?: string
          storage_path?: string
          thumbnail_url?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdf_files_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdf_files_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "monthly_contributor_leaderboard"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "pdf_files_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdf_files_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_rep_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pdf_summaries: {
        Row: {
          created_at: string | null
          id: string
          pdf_file_id: string
          summary: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          pdf_file_id: string
          summary: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          pdf_file_id?: string
          summary?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdf_summaries_pdf_file_id_fkey"
            columns: ["pdf_file_id"]
            isOneToOne: false
            referencedRelation: "pdf_files"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdf_summaries_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "monthly_contributor_leaderboard"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "pdf_summaries_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdf_summaries_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_rep_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pq_courses: {
        Row: {
          code: string
          color: string | null
          created_at: string | null
          id: string
          level: number
          name: string
          semester: string
        }
        ComputedFields: never
        Insert: {
          code: string
          color?: string | null
          created_at?: string | null
          id?: string
          level: number
          name: string
          semester?: string
        }
        Update: {
          code?: string
          color?: string | null
          created_at?: string | null
          id?: string
          level?: number
          name?: string
          semester?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          age: number | null
          avatar_url: string | null
          created_at: string | null
          date_of_birth: string | null
          default_category_id: string | null
          default_sort_order: string | null
          department_id: string | null
          discovery_source: string | null
          display_name: string | null
          email: string | null
          email_notifications_enabled: boolean | null
          faculty_id: string | null
          financial_literacy_interest: boolean | null
          full_name: string | null
          id: string
          is_insider: boolean | null
          is_student: boolean | null
          level: number | null
          nickname: string | null
          onboarding_complete: boolean
          phone_number: string | null
          preferred_theme: string | null
          school: string | null
          terms_accepted: boolean | null
          terms_accepted_at: string | null
          total_storage_used: number | null
          usage_reason: string | null
        }
        ComputedFields: never
        Insert: {
          age?: number | null
          avatar_url?: string | null
          created_at?: string | null
          date_of_birth?: string | null
          default_category_id?: string | null
          default_sort_order?: string | null
          department_id?: string | null
          discovery_source?: string | null
          display_name?: string | null
          email?: string | null
          email_notifications_enabled?: boolean | null
          faculty_id?: string | null
          financial_literacy_interest?: boolean | null
          full_name?: string | null
          id: string
          is_insider?: boolean | null
          is_student?: boolean | null
          level?: number | null
          nickname?: string | null
          onboarding_complete?: boolean
          phone_number?: string | null
          preferred_theme?: string | null
          school?: string | null
          terms_accepted?: boolean | null
          terms_accepted_at?: string | null
          total_storage_used?: number | null
          usage_reason?: string | null
        }
        Update: {
          age?: number | null
          avatar_url?: string | null
          created_at?: string | null
          date_of_birth?: string | null
          default_category_id?: string | null
          default_sort_order?: string | null
          department_id?: string | null
          discovery_source?: string | null
          display_name?: string | null
          email?: string | null
          email_notifications_enabled?: boolean | null
          faculty_id?: string | null
          financial_literacy_interest?: boolean | null
          full_name?: string | null
          id?: string
          is_insider?: boolean | null
          is_student?: boolean | null
          level?: number | null
          nickname?: string | null
          onboarding_complete?: boolean
          phone_number?: string | null
          preferred_theme?: string | null
          school?: string | null
          terms_accepted?: boolean | null
          terms_accepted_at?: string | null
          total_storage_used?: number | null
          usage_reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_default_category_id_fkey"
            columns: ["default_category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_faculty_id_fkey"
            columns: ["faculty_id"]
            isOneToOne: false
            referencedRelation: "faculties"
            referencedColumns: ["id"]
          },
        ]
      }
      standalone_documents: {
        Row: {
          category: string
          created_at: string
          department_id: string
          file_path: string
          file_size: number
          id: string
          thumbnail_path: string | null
          title: string
          updated_at: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          department_id: string
          file_path: string
          file_size?: number
          id?: string
          thumbnail_path?: string | null
          title: string
          updated_at?: string
          uploaded_by?: string | null
        }
        Update: {
          category?: string
          created_at?: string
          department_id?: string
          file_path?: string
          file_size?: number
          id?: string
          thumbnail_path?: string | null
          title?: string
          updated_at?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "standalone_documents_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
        ]
      }
      study_guides: {
        Row: {
          content: NonNullable<Json>
          created_at: string | null
          id: string
          pdf_file_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: NonNullable<Json>
          created_at?: string | null
          id?: string
          pdf_file_id: string
          user_id: string
        }
        Update: {
          content?: NonNullable<Json>
          created_at?: string | null
          id?: string
          pdf_file_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "study_guides_pdf_file_id_fkey"
            columns: ["pdf_file_id"]
            isOneToOne: false
            referencedRelation: "pdf_files"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "study_guides_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "monthly_contributor_leaderboard"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "study_guides_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "study_guides_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_rep_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_activity_logs: {
        Row: {
          activity_type: string
          created_at: string | null
          details: Json | null
          id: string
          ip_address: string | null
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activity_type: string
          created_at?: string | null
          details?: Json | null
          id?: string
          ip_address?: string | null
          user_agent?: string | null
          user_id: string
        }
        Update: {
          activity_type?: string
          created_at?: string | null
          details?: Json | null
          id?: string
          ip_address?: string | null
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_notifications: {
        Row: {
          created_at: string | null
          department_id: string | null
          id: string
          is_read: boolean | null
          message: string | null
          metadata: Json | null
          notification_type: string
          title: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          department_id?: string | null
          id?: string
          is_read?: boolean | null
          message?: string | null
          metadata?: Json | null
          notification_type: string
          title?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          department_id?: string | null
          id?: string
          is_read?: boolean | null
          message?: string | null
          metadata?: Json | null
          notification_type?: string
          title?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_notifications_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string | null
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_sessions: {
        Row: {
          activities: NonNullable<Json>
          activity_summary: Json | null
          created_at: string | null
          duration_seconds: number | null
          id: string
          is_active: boolean
          login_at: string
          logout_at: string | null
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activities?: NonNullable<Json>
          activity_summary?: Json | null
          created_at?: string | null
          duration_seconds?: number | null
          id?: string
          is_active?: boolean
          login_at?: string
          logout_at?: string | null
          user_agent?: string | null
          user_id: string
        }
        Update: {
          activities?: NonNullable<Json>
          activity_summary?: Json | null
          created_at?: string | null
          duration_seconds?: number | null
          id?: string
          is_active?: boolean
          login_at?: string
          logout_at?: string | null
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      contributor_leaderboard: {
        Row: {
          approved_count: number | null
          avatar_url: string | null
          department_id: string | null
          department_name: string | null
          display_name: string | null
          overall_rank: number | null
          total_points: number | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "profiles_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
        ]
      }
      courses_with_note_counts: {
        Row: {
          assignment_count: number | null
          code: string | null
          created_at: string | null
          credit_units: number | null
          department_id: string | null
          handout_count: number | null
          id: string | null
          lecture_note_count: number | null
          level: number | null
          name: string | null
          note_count: number | null
          other_count: number | null
          past_question_count: number | null
          semester: string | null
          status: string | null
          suggested_by: string | null
          tutorial_count: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "courses_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
        ]
      }
      monthly_contributor_leaderboard: {
        Row: {
          avatar_url: string | null
          badges: Json | null
          department_id: string | null
          department_name: string | null
          display_name: string | null
          monthly_uploads: number | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "profiles_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
        ]
      }
      pq_courses_with_counts: {
        Row: {
          code: string | null
          color: string | null
          created_at: string | null
          id: string | null
          level: number | null
          name: string | null
          question_count: number | null
          semester: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      public_rep_profiles: {
        Row: {
          avatar_url: string | null
          created_at: string | null
          department_id: string | null
          display_name: string | null
          id: string | null
          is_insider: boolean | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string | null
          department_id?: string | null
          display_name?: string | null
          id?: string | null
          is_insider?: boolean | null
        }
        Update: {
          avatar_url?: string | null
          created_at?: string | null
          department_id?: string | null
          display_name?: string | null
          id?: string | null
          is_insider?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      admin_active_user_windows: {
        Args: { p_department?: string | null; p_level?: number | null }
        Returns: {
          daily: number
          weekly: number
          monthly: number
          report_day: string
          as_of: string
        }[]
      }
      admin_intelligence_analytics: {
        Args: { p_start: string; p_end: string; p_department?: string | null; p_level?: number | null; p_grain?: string }
        Returns: Json
      }
      admin_delete_course: {
        Args: { _course_id: string }
        Returns: {
          orphaned_file_path: string
        }[]
      }
      admin_delete_user_account: {
        Args: { p_user_id: string }
        Returns: undefined
      }
      admin_merge_pending_course: {
        Args: { _source_id: string; _target_id: string }
        Returns: undefined
      }
      admin_set_department_order: {
        Args: { _ordered_ids: string[] }
        Returns: undefined
      }
      admin_set_faculty_order: {
        Args: { _ordered_ids: string[] }
        Returns: undefined
      }
      approve_community_upload: {
        Args: {
          p_note?: string
          p_reviewer_id: string
          p_title?: string
          p_upload_id: string
        }
        Returns: undefined
      }
      approve_pq_upload: {
        Args: {
          p_note?: string
          p_reviewer_id: string
          p_title?: string
          p_upload_id: string
        }
        Returns: undefined
      }
      check_duplicate_upload: {
        Args: {
          p_course_id: string
          p_file_hash: string
          p_file_name: string
          p_file_size: number
        }
        Returns: {
          created_at: string
          id: string
          original_file_name: string
          status: string
          title: string
        }[]
      }
      cleanup_orphaned_lecture_note_file: {
        Args: { _file_path: string }
        Returns: boolean
      }
      ensure_course: {
        Args: {
          _code: string
          _credit_units?: number
          _dept_id: string
          _level: number
          _name: string
          _semester: string
        }
        Returns: string
      }
      file_path_reference_count: {
        Args: { _file_path: string }
        Returns: number
      }
      get_rep_public_info: {
        Args: { rep_user_id: string }
        Returns: {
          avatar_url: string
          department_id: string
          display_name: string
          id: string
        }[]
      }
      get_tile_upload_bucket_config: {
        Args: Record<PropertyKey, never>
        Returns: {
          allowed_mime_types: string[]
          bucket_exists: boolean
          bucket_id: string
          missing_mime_types: string[]
        }[]
      }
      get_user_profile_summary: {
        Args: { p_user_id: string }
        Returns: {
          avatar_url: string
          created_at: string
          department_id: string
          department_name: string
          display_name: string
          email: string
          full_name: string
          id: string
          pdf_count: number
          total_storage_used: number
          unread_notification_count: number
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      insert_activity_event: {
        Args: {
          p_action: string
          p_context?: Json
          p_resource: string
          p_session_id: string
          p_status: string
          p_timestamp: string
          p_user_id: string
        }
        Returns: undefined
      }
      pending_catalog_contributions: {
        Args: Record<PropertyKey, never>
        Returns: {
          courses: Json
          created_at: string
          department_id: string
          department_name: string
          faculty_id: string
          id: string
          level: number
          semester: string
          submitter_department: string
          submitter_name: string
        }[]
      }
      purge_old_session_data: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      record_failed_login_attempt: {
        Args: {
          p_context?: Json
          p_identifier: string
          p_ip_address?: string
          p_session_id?: string
          p_user_agent?: string
        }
        Returns: number
      }
      reject_community_upload: {
        Args: { p_note?: string; p_reviewer_id: string; p_upload_id: string }
        Returns: undefined
      }
      reorder_departments: {
        Args: { _ordered_ids: string[] }
        Returns: undefined
      }
      rep_copy_lecture_note: {
        Args: {
          _source_note_id: string
          _target_course_code: string
          _target_course_name: string
          _target_dept_ids: string[]
          _target_level: number
          _target_semester: string
          _title_override?: string
        }
        Returns: Json
      }
      rep_same_faculty: {
        Args: { _dept_id: string; _user_id: string }
        Returns: boolean
      }
      rep_upload_lecture_note: {
        Args: {
          _course_id: string
          _display_name: string
          _file_path: string
          _file_size: number
          _level?: number
          _material_type?: string
          _title: string
        }
        Returns: string
      }
      review_catalog_contribution: {
        Args: { approve: boolean; request_id: string }
        Returns: undefined
      }
      update_user_storage: {
        Args: { p_size_delta: number; p_user_id: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "user" | "rep"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "user", "rep"],
    },
  },
} as const
