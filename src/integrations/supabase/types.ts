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
    PostgrestVersion: "14.4"
  }
  public: {
    Tables: {
      auto_notification_fires: {
        Row: {
          client_id: string
          created_at: string
          fire_date: string
          id: string
          log_id: string | null
          rule_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          fire_date: string
          id?: string
          log_id?: string | null
          rule_id: string
          user_id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          fire_date?: string
          id?: string
          log_id?: string | null
          rule_id?: string
          user_id?: string
        }
        Relationships: []
      }
      auto_notification_rules: {
        Row: {
          body: string
          created_at: string
          days_offset: number
          enabled: boolean
          id: string
          last_run_at: string | null
          name: string
          send_hour: number
          title: string
          trigger_type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          days_offset?: number
          enabled?: boolean
          id?: string
          last_run_at?: string | null
          name: string
          send_hour?: number
          title: string
          trigger_type?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          days_offset?: number
          enabled?: boolean
          id?: string
          last_run_at?: string | null
          name?: string
          send_hour?: number
          title?: string
          trigger_type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      brand_settings: {
        Row: {
          background_color: string | null
          beta_features: NonNullable<Json>
          brand_name: string
          cover_subtitle: string | null
          created_at: string
          due_soon_days: number
          exercise_categories: string[] | null
          footer_text: string
          id: string
          logo_url: string | null
          muscle_groups: string[] | null
          payment_instructions: string | null
          primary_color: string
          secondary_color: string
          service_plans: NonNullable<Json>
          show_logo_pdf: boolean | null
          show_subtitle_pdf: boolean | null
          subtitle: string | null
          text_color: string | null
          updated_at: string
          user_id: string
          website_url: string | null
        }
        ComputedFields: never
        Insert: {
          background_color?: string | null
          beta_features?: NonNullable<Json>
          brand_name?: string
          cover_subtitle?: string | null
          created_at?: string
          due_soon_days?: number
          exercise_categories?: string[] | null
          footer_text?: string
          id?: string
          logo_url?: string | null
          muscle_groups?: string[] | null
          payment_instructions?: string | null
          primary_color?: string
          secondary_color?: string
          service_plans?: NonNullable<Json>
          show_logo_pdf?: boolean | null
          show_subtitle_pdf?: boolean | null
          subtitle?: string | null
          text_color?: string | null
          updated_at?: string
          user_id: string
          website_url?: string | null
        }
        Update: {
          background_color?: string | null
          beta_features?: NonNullable<Json>
          brand_name?: string
          cover_subtitle?: string | null
          created_at?: string
          due_soon_days?: number
          exercise_categories?: string[] | null
          footer_text?: string
          id?: string
          logo_url?: string | null
          muscle_groups?: string[] | null
          payment_instructions?: string | null
          primary_color?: string
          secondary_color?: string
          service_plans?: NonNullable<Json>
          show_logo_pdf?: boolean | null
          show_subtitle_pdf?: boolean | null
          subtitle?: string | null
          text_color?: string | null
          updated_at?: string
          user_id?: string
          website_url?: string | null
        }
        Relationships: []
      }
      client_access_tokens: {
        Row: {
          client_id: string
          created_at: string
          id: string
          last_accessed_at: string | null
          revoked_at: string | null
          token: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          id?: string
          last_accessed_at?: string | null
          revoked_at?: string | null
          token: string
          user_id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          id?: string
          last_accessed_at?: string | null
          revoked_at?: string | null
          token?: string
          user_id?: string
        }
        Relationships: []
      }
      client_logins: {
        Row: {
          client_id: string
          created_at: string
          email: string
          id: string
          password_hash: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          email: string
          id?: string
          password_hash: string
          updated_at?: string
          user_id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          email?: string
          id?: string
          password_hash?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      client_payments: {
        Row: {
          amount: number | null
          client_id: string
          created_at: string
          currency: string | null
          cycles_covered: number
          id: string
          manual_period: boolean
          method: string
          notes: string | null
          payment_date: string
          period_end: string
          period_start: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          client_id: string
          created_at?: string
          currency?: string | null
          cycles_covered?: number
          id?: string
          manual_period?: boolean
          method?: string
          notes?: string | null
          payment_date?: string
          period_end: string
          period_start: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number | null
          client_id?: string
          created_at?: string
          currency?: string | null
          cycles_covered?: number
          id?: string
          manual_period?: boolean
          method?: string
          notes?: string | null
          payment_date?: string
          period_end?: string
          period_start?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      client_progress: {
        Row: {
          client_id: string
          created_at: string
          date: string
          id: string
          notes: string | null
          photo_paths: string[] | null
          updated_at: string
          user_id: string
          weight_kg: number | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          date?: string
          id?: string
          notes?: string | null
          photo_paths?: string[] | null
          updated_at?: string
          user_id: string
          weight_kg?: number | null
        }
        Update: {
          client_id?: string
          created_at?: string
          date?: string
          id?: string
          notes?: string | null
          photo_paths?: string[] | null
          updated_at?: string
          user_id?: string
          weight_kg?: number | null
        }
        Relationships: []
      }
      client_signups: {
        Row: {
          accepted_client_id: string | null
          coach_user_id: string
          created_at: string
          email: string
          id: string
          ip_hash: string | null
          name: string
          notes: string | null
          phone: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_client_id?: string | null
          coach_user_id: string
          created_at?: string
          email: string
          id?: string
          ip_hash?: string | null
          name: string
          notes?: string | null
          phone: string
          status?: string
          updated_at?: string
        }
        Update: {
          accepted_client_id?: string | null
          coach_user_id?: string
          created_at?: string
          email?: string
          id?: string
          ip_hash?: string | null
          name?: string
          notes?: string | null
          phone?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_signups_accepted_client_id_fkey"
            columns: ["accepted_client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_subscriptions: {
        Row: {
          amount: number | null
          auto_renew_pending: boolean
          billing_day: number | null
          client_id: string
          created_at: string
          currency: string | null
          cycle_count: number
          cycle_days: number
          cycle_mode: string
          cycle_unit: string
          due_override_date: string | null
          due_override_reason: string | null
          id: string
          notes: string | null
          plan_name: string | null
          start_date: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          auto_renew_pending?: boolean
          billing_day?: number | null
          client_id: string
          created_at?: string
          currency?: string | null
          cycle_count?: number
          cycle_days?: number
          cycle_mode?: string
          cycle_unit?: string
          due_override_date?: string | null
          due_override_reason?: string | null
          id?: string
          notes?: string | null
          plan_name?: string | null
          start_date?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number | null
          auto_renew_pending?: boolean
          billing_day?: number | null
          client_id?: string
          created_at?: string
          currency?: string | null
          cycle_count?: number
          cycle_days?: number
          cycle_mode?: string
          cycle_unit?: string
          due_override_date?: string | null
          due_override_reason?: string | null
          id?: string
          notes?: string | null
          plan_name?: string | null
          start_date?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      client_update_acknowledgements: {
        Row: {
          accepted_at: string
          client_id: string
          release_key: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string
          client_id: string
          release_key: string
        }
        Update: {
          accepted_at?: string
          client_id?: string
          release_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_update_acknowledgements_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          check_start_date: string | null
          created_at: string
          email: string | null
          goal: string
          id: string
          name: string
          notes: string | null
          phone: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          check_start_date?: string | null
          created_at?: string
          email?: string | null
          goal?: string
          id?: string
          name: string
          notes?: string | null
          phone?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          check_start_date?: string | null
          created_at?: string
          email?: string | null
          goal?: string
          id?: string
          name?: string
          notes?: string | null
          phone?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      coach_alerts: {
        Row: {
          body: string
          client_id: string | null
          event_key: string
          id: string
          kind: string
          occurred_at: string
          read_at: string | null
          resolved_at: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          client_id?: string | null
          event_key: string
          id?: string
          kind: string
          occurred_at?: string
          read_at?: string | null
          resolved_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string
          client_id?: string | null
          event_key?: string
          id?: string
          kind?: string
          occurred_at?: string
          read_at?: string | null
          resolved_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "coach_alerts_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      exercise_set_logs: {
        Row: {
          block_id: string
          client_id: string
          created_at: string
          exercise_id: string | null
          exercise_name: string | null
          id: string
          item_id: string
          logged_at: string
          notes: string | null
          program_id: string
          reps: number | null
          session_id: string | null
          set_number: number
          updated_at: string
          user_id: string
          weight_kg: number | null
        }
        ComputedFields: never
        Insert: {
          block_id: string
          client_id: string
          created_at?: string
          exercise_id?: string | null
          exercise_name?: string | null
          id?: string
          item_id: string
          logged_at?: string
          notes?: string | null
          program_id: string
          reps?: number | null
          session_id?: string | null
          set_number: number
          updated_at?: string
          user_id: string
          weight_kg?: number | null
        }
        Update: {
          block_id?: string
          client_id?: string
          created_at?: string
          exercise_id?: string | null
          exercise_name?: string | null
          id?: string
          item_id?: string
          logged_at?: string
          notes?: string | null
          program_id?: string
          reps?: number | null
          session_id?: string | null
          set_number?: number
          updated_at?: string
          user_id?: string
          weight_kg?: number | null
        }
        Relationships: []
      }
      exercises: {
        Row: {
          category: string
          created_at: string
          description: string | null
          id: string
          muscle_group: string
          name: string
          status: string
          thumbnail_url: string | null
          updated_at: string
          user_id: string
          youtube_url: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          muscle_group?: string
          name: string
          status?: string
          thumbnail_url?: string | null
          updated_at?: string
          user_id: string
          youtube_url?: string | null
        }
        Update: {
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          muscle_group?: string
          name?: string
          status?: string
          thumbnail_url?: string | null
          updated_at?: string
          user_id?: string
          youtube_url?: string | null
        }
        Relationships: []
      }
      notification_logs: {
        Row: {
          body: string
          created_at: string
          delivered: number
          failed: number
          id: string
          recipients: NonNullable<Json>
          removed: number
          rule_id: string | null
          scheduled_id: string | null
          sent_at: string
          source: string
          status: string
          target_client_ids: string[]
          target_type: string
          title: string
          total_subs: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          delivered?: number
          failed?: number
          id?: string
          recipients?: NonNullable<Json>
          removed?: number
          rule_id?: string | null
          scheduled_id?: string | null
          sent_at?: string
          source?: string
          status?: string
          target_client_ids?: string[]
          target_type?: string
          title: string
          total_subs?: number
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          delivered?: number
          failed?: number
          id?: string
          recipients?: NonNullable<Json>
          removed?: number
          rule_id?: string | null
          scheduled_id?: string | null
          sent_at?: string
          source?: string
          status?: string
          target_client_ids?: string[]
          target_type?: string
          title?: string
          total_subs?: number
          user_id?: string
        }
        Relationships: []
      }
      payment_notifications: {
        Row: {
          client_id: string
          confirmed_payment_id: string | null
          created_at: string
          id: string
          method: string
          notified_at: string
          payment_date: string | null
          reference: string | null
          rejection_reason: string | null
          reviewed_at: string | null
          status: string
          subscription_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          confirmed_payment_id?: string | null
          created_at?: string
          id?: string
          method?: string
          notified_at?: string
          payment_date?: string | null
          reference?: string | null
          rejection_reason?: string | null
          reviewed_at?: string | null
          status?: string
          subscription_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          client_id?: string
          confirmed_payment_id?: string | null
          created_at?: string
          id?: string
          method?: string
          notified_at?: string
          payment_date?: string | null
          reference?: string | null
          rejection_reason?: string | null
          reviewed_at?: string | null
          status?: string
          subscription_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      pdf_exports: {
        Row: {
          client_id: string | null
          exported_at: string
          file_name: string
          file_url: string | null
          id: string
          program_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          exported_at?: string
          file_name: string
          file_url?: string | null
          id?: string
          program_id?: string | null
          user_id: string
        }
        Update: {
          client_id?: string | null
          exported_at?: string
          file_name?: string
          file_url?: string | null
          id?: string
          program_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdf_exports_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pdf_exports_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "workout_programs"
            referencedColumns: ["id"]
          },
        ]
      }
      program_blocks: {
        Row: {
          block_type: string
          created_at: string
          id: string
          name: string
          notes: string | null
          order_index: number
          program_id: string
        }
        ComputedFields: never
        Insert: {
          block_type?: string
          created_at?: string
          id?: string
          name: string
          notes?: string | null
          order_index?: number
          program_id: string
        }
        Update: {
          block_type?: string
          created_at?: string
          id?: string
          name?: string
          notes?: string | null
          order_index?: number
          program_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "program_blocks_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "workout_programs"
            referencedColumns: ["id"]
          },
        ]
      }
      program_items: {
        Row: {
          block_id: string
          created_at: string
          exercise_id: string | null
          exercise_name: string | null
          id: string
          item_type: string
          notes: string | null
          order_index: number
          reps: string | null
          rest: string | null
          rir: string | null
          rpe: string | null
          sets: string | null
          superset_group_id: string | null
          tempo: string | null
          text_content: string | null
          youtube_url: string | null
        }
        ComputedFields: never
        Insert: {
          block_id: string
          created_at?: string
          exercise_id?: string | null
          exercise_name?: string | null
          id?: string
          item_type?: string
          notes?: string | null
          order_index?: number
          reps?: string | null
          rest?: string | null
          rir?: string | null
          rpe?: string | null
          sets?: string | null
          superset_group_id?: string | null
          tempo?: string | null
          text_content?: string | null
          youtube_url?: string | null
        }
        Update: {
          block_id?: string
          created_at?: string
          exercise_id?: string | null
          exercise_name?: string | null
          id?: string
          item_type?: string
          notes?: string | null
          order_index?: number
          reps?: string | null
          rest?: string | null
          rir?: string | null
          rpe?: string | null
          sets?: string | null
          superset_group_id?: string | null
          tempo?: string | null
          text_content?: string | null
          youtube_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "program_items_block_id_fkey"
            columns: ["block_id"]
            isOneToOne: false
            referencedRelation: "program_blocks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "program_items_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          client_id: string | null
          created_at: string
          endpoint: string
          id: string
          last_used_at: string
          p256dh: string
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          auth: string
          client_id?: string | null
          created_at?: string
          endpoint: string
          id?: string
          last_used_at?: string
          p256dh: string
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          auth?: string
          client_id?: string | null
          created_at?: string
          endpoint?: string
          id?: string
          last_used_at?: string
          p256dh?: string
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      scheduled_notifications: {
        Row: {
          body: string
          created_at: string
          error: string | null
          id: string
          log_id: string | null
          scheduled_at: string
          status: string
          target_client_ids: string[]
          target_type: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          error?: string | null
          id?: string
          log_id?: string | null
          scheduled_at: string
          status?: string
          target_client_ids?: string[]
          target_type?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          error?: string | null
          id?: string
          log_id?: string | null
          scheduled_at?: string
          status?: string
          target_client_ids?: string[]
          target_type?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      subscription_changes: {
        Row: {
          client_id: string
          created_at: string
          field: string
          id: string
          new_value: string | null
          old_value: string | null
          reason: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          field: string
          id?: string
          new_value?: string | null
          old_value?: string | null
          reason?: string | null
          user_id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          field?: string
          id?: string
          new_value?: string | null
          old_value?: string | null
          reason?: string | null
          user_id?: string
        }
        Relationships: []
      }
      template_blocks: {
        Row: {
          block_type: string
          created_at: string
          id: string
          name: string
          notes: string | null
          order_index: number
          template_id: string
        }
        ComputedFields: never
        Insert: {
          block_type?: string
          created_at?: string
          id?: string
          name: string
          notes?: string | null
          order_index?: number
          template_id: string
        }
        Update: {
          block_type?: string
          created_at?: string
          id?: string
          name?: string
          notes?: string | null
          order_index?: number
          template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "template_blocks_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "workout_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      template_items: {
        Row: {
          block_id: string
          created_at: string
          exercise_id: string | null
          exercise_name: string | null
          id: string
          item_type: string
          notes: string | null
          order_index: number
          reps: string | null
          rest: string | null
          rir: string | null
          rpe: string | null
          sets: string | null
          superset_group_id: string | null
          tempo: string | null
          text_content: string | null
          youtube_url: string | null
        }
        ComputedFields: never
        Insert: {
          block_id: string
          created_at?: string
          exercise_id?: string | null
          exercise_name?: string | null
          id?: string
          item_type?: string
          notes?: string | null
          order_index?: number
          reps?: string | null
          rest?: string | null
          rir?: string | null
          rpe?: string | null
          sets?: string | null
          superset_group_id?: string | null
          tempo?: string | null
          text_content?: string | null
          youtube_url?: string | null
        }
        Update: {
          block_id?: string
          created_at?: string
          exercise_id?: string | null
          exercise_name?: string | null
          id?: string
          item_type?: string
          notes?: string | null
          order_index?: number
          reps?: string | null
          rest?: string | null
          rir?: string | null
          rpe?: string | null
          sets?: string | null
          superset_group_id?: string | null
          tempo?: string | null
          text_content?: string | null
          youtube_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "template_items_block_id_fkey"
            columns: ["block_id"]
            isOneToOne: false
            referencedRelation: "template_blocks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "template_items_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_programs: {
        Row: {
          client_id: string
          cover_text: string | null
          created_at: string
          date: string
          id: string
          is_latest: boolean
          name: string
          notes: string | null
          objective: string | null
          template_id: string | null
          updated_at: string
          user_id: string
          version: number
          visible_columns: string[] | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          cover_text?: string | null
          created_at?: string
          date?: string
          id?: string
          is_latest?: boolean
          name: string
          notes?: string | null
          objective?: string | null
          template_id?: string | null
          updated_at?: string
          user_id: string
          version?: number
          visible_columns?: string[] | null
        }
        Update: {
          client_id?: string
          cover_text?: string | null
          created_at?: string
          date?: string
          id?: string
          is_latest?: boolean
          name?: string
          notes?: string | null
          objective?: string | null
          template_id?: string | null
          updated_at?: string
          user_id?: string
          version?: number
          visible_columns?: string[] | null
        }
        Relationships: [
          {
            foreignKeyName: "workout_programs_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_programs_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "workout_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_sessions: {
        Row: {
          block_id: string
          client_id: string
          completed_at: string
          created_at: string
          day_name: string | null
          duration_seconds: number | null
          feedback: string | null
          id: string
          program_id: string
          started_at: string | null
          user_id: string
          week_number: number
        }
        ComputedFields: never
        Insert: {
          block_id: string
          client_id: string
          completed_at?: string
          created_at?: string
          day_name?: string | null
          duration_seconds?: number | null
          feedback?: string | null
          id?: string
          program_id: string
          started_at?: string | null
          user_id: string
          week_number?: number
        }
        Update: {
          block_id?: string
          client_id?: string
          completed_at?: string
          created_at?: string
          day_name?: string | null
          duration_seconds?: number | null
          feedback?: string | null
          id?: string
          program_id?: string
          started_at?: string | null
          user_id?: string
          week_number?: number
        }
        Relationships: []
      }
      workout_templates: {
        Row: {
          category: string
          created_at: string
          id: string
          level: string | null
          name: string
          notes: string | null
          objective: string | null
          status: string
          updated_at: string
          user_id: string
          visible_columns: string[] | null
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          id?: string
          level?: string | null
          name: string
          notes?: string | null
          objective?: string | null
          status?: string
          updated_at?: string
          user_id: string
          visible_columns?: string[] | null
        }
        Update: {
          category?: string
          created_at?: string
          id?: string
          level?: string | null
          name?: string
          notes?: string | null
          objective?: string | null
          status?: string
          updated_at?: string
          user_id?: string
          visible_columns?: string[] | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _add_cycles: {
        Args: { _anchor: string; _count: number; _n: number; _unit: string }
        Returns: string
      }
      _advance_payment_coverage: {
        Args: {
          _anchor: string
          _count: number
          _cycles: number
          _start: string
          _unit: string
        }
        Returns: string
      }
      _client_next_due: {
        Args: { _client_id: string; _user_id: string }
        Returns: string
      }
      _client_overdue_days: {
        Args: { _client_id: string; _user_id: string }
        Returns: number
      }
      accept_client_update_by_token: { Args: { _token: string }; Returns: Json }
      accept_signup: { Args: { _signup_id: string }; Returns: Json }
      auto_suspend_if_overdue: {
        Args: { _client_id: string; _user_id: string }
        Returns: boolean
      }
      client_update_status_by_token: { Args: { _token: string }; Returns: Json }
      complete_day_by_token: {
        Args: { _block_id: string; _token: string }
        Returns: Json
      }
      confirm_payment_and_reactivate: {
        Args: {
          _amount?: number
          _client_id: string
          _currency?: string
          _cycles?: number
          _manual?: boolean
          _method?: string
          _notes?: string
          _payment_date: string
          _period_end: string
          _period_start: string
        }
        Returns: Json
      }
      delete_progress_by_token: {
        Args: { _entry_id: string; _token: string }
        Returns: Json
      }
      delete_set_by_token: {
        Args: { _item_id: string; _set_number: number; _token: string }
        Returns: Json
      }
      finish_workout_by_token: {
        Args: {
          _block_id: string
          _duration_seconds: number
          _feedback: string
          _token: string
        }
        Returns: Json
      }
      get_client_login_email: { Args: { _client_id: string }; Returns: string }
      get_exercise_history_by_token: {
        Args: { _item_id: string; _limit?: number; _token: string }
        Returns: Json
      }
      get_membership_by_token: { Args: { _token: string }; Returns: Json }
      get_program_by_token: { Args: { _token: string }; Returns: Json }
      get_progress_by_token: { Args: { _token: string }; Returns: Json }
      get_sessions_by_token: { Args: { _token: string }; Returns: Json }
      get_set_logs_by_token: {
        Args: { _item_ids: string[]; _token: string }
        Returns: Json
      }
      get_set_logs_for_coach: {
        Args: { _client_id: string; _days_back?: number }
        Returns: Json
      }
      insert_progress_by_token: {
        Args: {
          _notes: string
          _photo_paths: string[]
          _token: string
          _weight_kg: number
        }
        Returns: Json
      }
      log_set_by_token: {
        Args: {
          _item_id: string
          _notes?: string
          _reps: number
          _set_number: number
          _token: string
          _weight_kg: number
        }
        Returns: Json
      }
      notify_payment_by_token: {
        Args: {
          _method: string
          _payment_date: string
          _reference: string
          _token: string
        }
        Returns: Json
      }
      reactivate_client: { Args: { _client_id: string }; Returns: boolean }
      refresh_all_coach_alerts: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      refresh_my_coach_alerts: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      register_push_by_token: {
        Args: {
          _auth: string
          _endpoint: string
          _p256dh: string
          _token: string
          _user_agent: string
        }
        Returns: Json
      }
      register_push_for_coach: {
        Args: {
          _auth: string
          _endpoint: string
          _p256dh: string
          _user_agent: string
        }
        Returns: Json
      }
      reject_signup: { Args: { _signup_id: string }; Returns: Json }
      run_auto_suspend_all: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      run_auto_suspend_for_coach: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      set_client_credentials: {
        Args: { _client_id: string; _email: string; _password: string }
        Returns: Json
      }
      submit_signup: {
        Args: { _email: string; _name: string; _notes?: string; _phone: string }
        Returns: Json
      }
      suspend_client: { Args: { _client_id: string }; Returns: boolean }
      sync_coach_alerts: { Args: { _owner: string }; Returns: undefined }
      uncomplete_day_by_token: {
        Args: { _block_id: string; _token: string }
        Returns: Json
      }
      unregister_push_by_token: {
        Args: { _endpoint: string; _token: string }
        Returns: Json
      }
      unregister_push_for_coach: { Args: { _endpoint: string }; Returns: Json }
      update_progress_by_token: {
        Args: {
          _entry_id: string
          _notes: string
          _photo_paths: string[]
          _token: string
          _weight_kg: number
        }
        Returns: Json
      }
      verify_client_login: {
        Args: { _email: string; _password: string }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
