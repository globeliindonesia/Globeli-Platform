// Generated from Supabase (project: Globeli Indonesia Platform, used by Borderlink).
// Regenerate after every schema change. Keep the helper exports at the bottom.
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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      access_settings: {
        Row: {
          created_at: string
          id: number
          staff_email_domain: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: number
          staff_email_domain?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: number
          staff_email_domain?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      countries: {
        Row: {
          code: string
          created_at: string
          currency: string
          is_active: boolean
          name: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          currency: string
          is_active?: boolean
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          currency?: string
          is_active?: boolean
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      customer_addresses: {
        Row: {
          address: string
          address_line2: string | null
          city: string | null
          country_code: string
          created_at: string
          customer_id: string
          district: string | null
          id: string
          is_default: boolean
          label: string
          postal_code: string
          province: string | null
          recipient_name: string
          updated_at: string
        }
        Insert: {
          address: string
          address_line2?: string | null
          city?: string | null
          country_code: string
          created_at?: string
          customer_id: string
          district?: string | null
          id?: string
          is_default?: boolean
          label: string
          postal_code: string
          province?: string | null
          recipient_name: string
          updated_at?: string
        }
        Update: {
          address?: string
          address_line2?: string | null
          city?: string | null
          country_code?: string
          created_at?: string
          customer_id?: string
          district?: string | null
          id?: string
          is_default?: boolean
          label?: string
          postal_code?: string
          province?: string | null
          recipient_name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_addresses_country_code_fkey"
            columns: ["country_code"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "customer_addresses_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_credentials: {
        Row: {
          created_at: string
          customer_id: string
          failed_attempts: number
          locked_until: string | null
          password_changed_at: string
          password_hash: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          customer_id: string
          failed_attempts?: number
          locked_until?: string | null
          password_changed_at?: string
          password_hash: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          customer_id?: string
          failed_attempts?: number
          locked_until?: string | null
          password_changed_at?: string
          password_hash?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_credentials_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: true
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_phones: {
        Row: {
          created_at: string
          customer_id: string
          id: string
          is_primary: boolean
          phone: string
          updated_at: string
          verified_at: string | null
        }
        Insert: {
          created_at?: string
          customer_id: string
          id?: string
          is_primary?: boolean
          phone: string
          updated_at?: string
          verified_at?: string | null
        }
        Update: {
          created_at?: string
          customer_id?: string
          id?: string
          is_primary?: boolean
          phone?: string
          updated_at?: string
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_phones_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          avatar_url: string | null
          bio: string | null
          birth_date: string | null
          birth_place: string | null
          created_at: string
          email: string | null
          email_verified_at: string | null
          full_name: string | null
          gender: "male" | "female" | null
          id: string
          profile_completed_at: string | null
          referral_code: string | null
          signup_email: string | null
          signup_provider: string | null
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          birth_date?: string | null
          birth_place?: string | null
          created_at?: string
          email?: string | null
          email_verified_at?: string | null
          full_name?: string | null
          gender?: "male" | "female" | null
          id: string
          profile_completed_at?: string | null
          referral_code?: string | null
          signup_email?: string | null
          signup_provider?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          birth_date?: string | null
          birth_place?: string | null
          created_at?: string
          email?: string | null
          email_verified_at?: string | null
          full_name?: string | null
          gender?: "male" | "female" | null
          id?: string
          profile_completed_at?: string | null
          referral_code?: string | null
          signup_email?: string | null
          signup_provider?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      email_change_requests: {
        Row: {
          created_at: string
          customer_id: string
          id: string
          new_email: string
          old_email: string | null
          reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: "pending" | "approved" | "rejected"
          verified_at: string | null
        }
        Insert: {
          created_at?: string
          customer_id: string
          id?: string
          new_email: string
          old_email?: string | null
          reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: "pending" | "approved" | "rejected"
          verified_at?: string | null
        }
        Update: {
          created_at?: string
          customer_id?: string
          id?: string
          new_email?: string
          old_email?: string | null
          reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: "pending" | "approved" | "rejected"
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "email_change_requests_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      inquiries: {
        Row: {
          contact: string
          contact_channel: "email" | "whatsapp"
          created_at: string
          full_name: string
          id: string
          message: string
          page_path: string | null
          staff_notes: string | null
          status: "new" | "in_progress" | "closed"
          updated_at: string
          user_id: string | null
        }
        Insert: {
          contact: string
          contact_channel: "email" | "whatsapp"
          created_at?: string
          full_name: string
          id?: string
          message: string
          page_path?: string | null
          staff_notes?: string | null
          status?: "new" | "in_progress" | "closed"
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          contact?: string
          contact_channel?: "email" | "whatsapp"
          created_at?: string
          full_name?: string
          id?: string
          message?: string
          page_path?: string | null
          staff_notes?: string | null
          status?: "new" | "in_progress" | "closed"
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      inquiry_replies: {
        Row: {
          body: string
          channel: "email" | "whatsapp" | "note"
          created_at: string
          id: string
          inquiry_id: string
          staff_id: string | null
        }
        Insert: {
          body: string
          channel: "email" | "whatsapp" | "note"
          created_at?: string
          id?: string
          inquiry_id: string
          staff_id?: string | null
        }
        Update: {
          body?: string
          channel?: "email" | "whatsapp" | "note"
          created_at?: string
          id?: string
          inquiry_id?: string
          staff_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inquiry_replies_inquiry_id_fkey"
            columns: ["inquiry_id"]
            isOneToOne: false
            referencedRelation: "inquiries"
            referencedColumns: ["id"]
          },
        ]
      }
      loyalty_settings: {
        Row: {
          created_at: string
          id: number
          idr_per_point: number
          min_points_to_convert: number
          min_withdrawal_idr: number
          point_value_idr: number
          points_enabled: boolean
          referral_enabled: boolean
          referral_purchase_bonus_points: number
          signup_bonus_points: number
          topup_max_idr: number
          topup_min_idr: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: number
          idr_per_point?: number
          min_points_to_convert?: number
          min_withdrawal_idr?: number
          point_value_idr?: number
          points_enabled?: boolean
          referral_enabled?: boolean
          referral_purchase_bonus_points?: number
          signup_bonus_points?: number
          topup_max_idr?: number
          topup_min_idr?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: number
          idr_per_point?: number
          min_points_to_convert?: number
          min_withdrawal_idr?: number
          point_value_idr?: number
          points_enabled?: boolean
          referral_enabled?: boolean
          referral_purchase_bonus_points?: number
          signup_bonus_points?: number
          topup_max_idr?: number
          topup_min_idr?: number
          updated_at?: string
        }
        Relationships: []
      }
      phone_change_requests: {
        Row: {
          created_at: string
          customer_id: string
          id: string
          new_phone: string
          old_phone: string
          phone_id: string | null
          reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: "pending" | "approved" | "rejected"
          updated_at: string
          verified_at: string | null
        }
        Insert: {
          created_at?: string
          customer_id: string
          id?: string
          new_phone: string
          old_phone: string
          phone_id?: string | null
          reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: "pending" | "approved" | "rejected"
          updated_at?: string
          verified_at?: string | null
        }
        Update: {
          created_at?: string
          customer_id?: string
          id?: string
          new_phone?: string
          old_phone?: string
          phone_id?: string | null
          reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: "pending" | "approved" | "rejected"
          updated_at?: string
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "phone_change_requests_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "phone_change_requests_phone_id_fkey"
            columns: ["phone_id"]
            isOneToOne: false
            referencedRelation: "customer_phones"
            referencedColumns: ["id"]
          },
        ]
      }
      point_entries: {
        Row: {
          created_at: string
          created_by: string | null
          customer_id: string
          id: string
          kind: string
          note: string | null
          points: number
          redemption_id: string | null
          referee_id: string | null
          request_id: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          customer_id: string
          id?: string
          kind: string
          note?: string | null
          points: number
          redemption_id?: string | null
          referee_id?: string | null
          request_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          customer_id?: string
          id?: string
          kind?: string
          note?: string | null
          points?: number
          redemption_id?: string | null
          referee_id?: string | null
          request_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "point_entries_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "point_entries_referee_id_fkey"
            columns: ["referee_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "point_entries_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "shopping_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_attendance_days: {
        Row: {
          approval: string
          computed_at: string
          created_at: string
          department_id: string | null
          early_minutes: number
          first_in: string | null
          id: string
          last_out: string | null
          late_minutes: number
          leave_id: string | null
          missing_notified_at: string | null
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          scheduled_end: string | null
          scheduled_start: string | null
          status: string
          time_zone: string
          user_id: string
          work_date: string
          worked_seconds: number
        }
        Insert: {
          approval?: string
          computed_at?: string
          created_at?: string
          department_id?: string | null
          early_minutes?: number
          first_in?: string | null
          id?: string
          last_out?: string | null
          late_minutes?: number
          leave_id?: string | null
          missing_notified_at?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          scheduled_end?: string | null
          scheduled_start?: string | null
          status: string
          time_zone: string
          user_id: string
          work_date: string
          worked_seconds?: number
        }
        Update: {
          approval?: string
          computed_at?: string
          created_at?: string
          department_id?: string | null
          early_minutes?: number
          first_in?: string | null
          id?: string
          last_out?: string | null
          late_minutes?: number
          leave_id?: string | null
          missing_notified_at?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          scheduled_end?: string | null
          scheduled_start?: string | null
          status?: string
          time_zone?: string
          user_id?: string
          work_date?: string
          worked_seconds?: number
        }
        Relationships: [
          {
            foreignKeyName: "portal_attendance_days_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "portal_departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_attendance_days_leave_id_fkey"
            columns: ["leave_id"]
            isOneToOne: false
            referencedRelation: "portal_leave_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_attendance_days_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_attendance_days_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_comment_reactions: {
        Row: {
          comment_id: string
          created_at: string
          emoji: string
          user_id: string
        }
        Insert: {
          comment_id: string
          created_at?: string
          emoji: string
          user_id: string
        }
        Update: {
          comment_id?: string
          created_at?: string
          emoji?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_comment_reactions_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "portal_post_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_comment_reactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_account_requests: {
        Row: {
          birth_date: string | null
          birth_place: string | null
          created_at: string
          department_id: string
          email: string
          full_name: string
          function_id: string | null
          gender: string | null
          id: string
          join_date: string | null
          note: string
          phone: string | null
          position_name: string
          profile_id: string | null
          requested_by: string | null
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
        }
        Insert: {
          birth_date?: string | null
          birth_place?: string | null
          created_at?: string
          department_id: string
          email: string
          full_name: string
          function_id?: string | null
          gender?: string | null
          id?: string
          join_date?: string | null
          note?: string
          phone?: string | null
          position_name: string
          profile_id?: string | null
          requested_by?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          birth_date?: string | null
          birth_place?: string | null
          created_at?: string
          department_id?: string
          email?: string
          full_name?: string
          function_id?: string | null
          gender?: string | null
          id?: string
          join_date?: string | null
          note?: string
          phone?: string | null
          position_name?: string
          profile_id?: string | null
          requested_by?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_account_requests_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "portal_departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_account_requests_function_id_fkey"
            columns: ["function_id"]
            isOneToOne: false
            referencedRelation: "portal_department_functions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_account_requests_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_account_requests_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_account_requests_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_department_functions: {
        Row: {
          created_at: string
          department_id: string
          description: string
          id: string
          manager_id: string | null
          name: string
          permissions: string[]
          sort_order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          department_id: string
          description?: string
          id?: string
          manager_id?: string | null
          name: string
          permissions?: string[]
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          department_id?: string
          description?: string
          id?: string
          manager_id?: string | null
          name?: string
          permissions?: string[]
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_department_functions_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "portal_departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_department_functions_manager_id_fkey"
            columns: ["manager_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_departments: {
        Row: {
          created_at: string
          description: string
          head_id: string | null
          id: string
          name: string
          permissions: string[]
          sort_order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string
          head_id?: string | null
          id?: string
          name: string
          permissions?: string[]
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          head_id?: string | null
          id?: string
          name?: string
          permissions?: string[]
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_departments_head_id_fkey"
            columns: ["head_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_conversation_members: {
        Row: {
          conversation_id: string
          joined_at: string
          last_read_at: string
          role: string
          user_id: string
        }
        Insert: {
          conversation_id: string
          joined_at?: string
          last_read_at?: string
          role?: string
          user_id: string
        }
        Update: {
          conversation_id?: string
          joined_at?: string
          last_read_at?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_conversation_members_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "portal_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_conversation_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_conversations: {
        Row: {
          created_at: string
          created_by: string | null
          direct_key: string | null
          id: string
          kind: string
          last_message_at: string
          title: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          direct_key?: string | null
          id?: string
          kind: string
          last_message_at?: string
          title?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          direct_key?: string | null
          id?: string
          kind?: string
          last_message_at?: string
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_conversations_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_leave_requests: {
        Row: {
          attachments: Json
          created_at: string
          end_date: string
          id: string
          kind: string
          reason: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          start_date: string
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          attachments?: Json
          created_at?: string
          end_date: string
          id?: string
          kind: string
          reason: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          start_date: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          attachments?: Json
          created_at?: string
          end_date?: string
          id?: string
          kind?: string
          reason?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          start_date?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_leave_requests_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_leave_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_meet_storage_access: {
        Row: {
          created_at: string
          granted_by: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          granted_by?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          granted_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_meet_storage_access_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_meet_storage_access_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_meeting_consents: {
        Row: {
          accepted: boolean
          answered_at: string
          recording_id: string
          user_id: string
        }
        Insert: {
          accepted: boolean
          answered_at?: string
          recording_id: string
          user_id: string
        }
        Update: {
          accepted?: boolean
          answered_at?: string
          recording_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_meeting_consents_recording_id_fkey"
            columns: ["recording_id"]
            isOneToOne: false
            referencedRelation: "portal_meeting_recordings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_meeting_consents_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_meeting_guest_links: {
        Row: {
          created_at: string
          created_by: string | null
          meeting_id: string
          token: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          meeting_id: string
          token: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          meeting_id?: string
          token?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_meeting_guest_links_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_meeting_guest_links_meeting_id_fkey"
            columns: ["meeting_id"]
            isOneToOne: true
            referencedRelation: "portal_meetings"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_meeting_guests: {
        Row: {
          consent_at: string
          created_at: string
          decided_at: string | null
          decided_by: string | null
          email: string | null
          id: string
          joined_at: string | null
          last_ping_at: string
          left_at: string | null
          meeting_id: string
          name: string
          secret_hash: string
          status: string
          updated_at: string
        }
        Insert: {
          consent_at?: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          email?: string | null
          id?: string
          joined_at?: string | null
          last_ping_at?: string
          left_at?: string | null
          meeting_id: string
          name: string
          secret_hash: string
          status?: string
          updated_at?: string
        }
        Update: {
          consent_at?: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          email?: string | null
          id?: string
          joined_at?: string | null
          last_ping_at?: string
          left_at?: string | null
          meeting_id?: string
          name?: string
          secret_hash?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_meeting_guests_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_meeting_guests_meeting_id_fkey"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "portal_meetings"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_meeting_items: {
        Row: {
          assignee_id: string | null
          body: string
          created_at: string
          created_by: string | null
          done: boolean
          done_at: string | null
          due_date: string | null
          id: string
          kind: "decision" | "action" | "note"
          meeting_id: string
          updated_at: string
        }
        Insert: {
          assignee_id?: string | null
          body: string
          created_at?: string
          created_by?: string | null
          done?: boolean
          done_at?: string | null
          due_date?: string | null
          id?: string
          kind: "decision" | "action" | "note"
          meeting_id: string
          updated_at?: string
        }
        Update: {
          assignee_id?: string | null
          body?: string
          created_at?: string
          created_by?: string | null
          done?: boolean
          done_at?: string | null
          due_date?: string | null
          id?: string
          kind?: "decision" | "action" | "note"
          meeting_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_meeting_items_assignee_id_fkey"
            columns: ["assignee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_meeting_items_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_meeting_items_meeting_id_fkey"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "portal_meetings"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_meeting_members: {
        Row: {
          added_by: string | null
          admission: "invited" | "waiting" | "admitted" | "denied" | "removed"
          can_share: boolean
          can_speak: boolean
          can_video: boolean
          created_at: string
          first_joined_at: string | null
          in_room: boolean
          last_joined_at: string | null
          last_left_at: string | null
          last_ping_at: string | null
          meeting_id: string
          role: "host" | "cohost" | "participant"
          rsvp: "pending" | "accepted" | "declined"
          seconds_attended: number
          updated_at: string
          user_id: string
        }
        Insert: {
          added_by?: string | null
          admission?: "invited" | "waiting" | "admitted" | "denied" | "removed"
          can_share?: boolean
          can_speak?: boolean
          can_video?: boolean
          created_at?: string
          first_joined_at?: string | null
          in_room?: boolean
          last_joined_at?: string | null
          last_left_at?: string | null
          last_ping_at?: string | null
          meeting_id: string
          role?: "host" | "cohost" | "participant"
          rsvp?: "pending" | "accepted" | "declined"
          seconds_attended?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          added_by?: string | null
          admission?: "invited" | "waiting" | "admitted" | "denied" | "removed"
          can_share?: boolean
          can_speak?: boolean
          can_video?: boolean
          created_at?: string
          first_joined_at?: string | null
          in_room?: boolean
          last_joined_at?: string | null
          last_left_at?: string | null
          last_ping_at?: string | null
          meeting_id?: string
          role?: "host" | "cohost" | "participant"
          rsvp?: "pending" | "accepted" | "declined"
          seconds_attended?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_meeting_members_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_meeting_members_meeting_id_fkey"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "portal_meetings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_meeting_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_meeting_messages: {
        Row: {
          attachments: NonNullable<Json>
          body: string
          created_at: string
          deleted_at: string | null
          id: string
          meeting_id: string
          sender_id: string | null
        }
        Insert: {
          attachments?: NonNullable<Json>
          body?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          meeting_id: string
          sender_id?: string | null
        }
        Update: {
          attachments?: NonNullable<Json>
          body?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          meeting_id?: string
          sender_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "portal_meeting_messages_meeting_id_fkey"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "portal_meetings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_meeting_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_meeting_recordings: {
        Row: {
          created_at: string
          duration_seconds: number
          ended_at: string | null
          host_id: string | null
          id: string
          meeting_id: string
          mime: string | null
          participants: string[]
          requested_at: string
          requested_by: string | null
          segments: NonNullable<Json>
          size_bytes: number
          started_at: string | null
          status: "consent" | "recording" | "ready" | "failed" | "cancelled"
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          duration_seconds?: number
          ended_at?: string | null
          host_id?: string | null
          id?: string
          meeting_id: string
          mime?: string | null
          participants?: string[]
          requested_at?: string
          requested_by?: string | null
          segments?: NonNullable<Json>
          size_bytes?: number
          started_at?: string | null
          status?: "consent" | "recording" | "ready" | "failed" | "cancelled"
          title?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          duration_seconds?: number
          ended_at?: string | null
          host_id?: string | null
          id?: string
          meeting_id?: string
          mime?: string | null
          participants?: string[]
          requested_at?: string
          requested_by?: string | null
          segments?: NonNullable<Json>
          size_bytes?: number
          started_at?: string | null
          status?: "consent" | "recording" | "ready" | "failed" | "cancelled"
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_meeting_recordings_host_id_fkey"
            columns: ["host_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_meeting_recordings_meeting_id_fkey"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "portal_meetings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_meeting_recordings_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_meetings: {
        Row: {
          agenda: string
          chat_enabled: boolean
          created_at: string
          ended_at: string | null
          ends_at: string
          host_id: string | null
          id: string
          locked: boolean
          mute_on_join: boolean
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          screen_share: "everyone" | "hosts"
          started_at: string | null
          starts_at: string
          status: "pending" | "approved" | "rejected" | "cancelled" | "live" | "ended"
          summary: string
          summary_updated_at: string | null
          summary_updated_by: string | null
          title: string
          updated_at: string
          waiting_room: boolean
        }
        Insert: {
          agenda?: string
          chat_enabled?: boolean
          created_at?: string
          ended_at?: string | null
          ends_at: string
          host_id?: string | null
          id?: string
          locked?: boolean
          mute_on_join?: boolean
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          screen_share?: "everyone" | "hosts"
          started_at?: string | null
          starts_at: string
          status?: "pending" | "approved" | "rejected" | "cancelled" | "live" | "ended"
          summary?: string
          summary_updated_at?: string | null
          summary_updated_by?: string | null
          title: string
          updated_at?: string
          waiting_room?: boolean
        }
        Update: {
          agenda?: string
          chat_enabled?: boolean
          created_at?: string
          ended_at?: string | null
          ends_at?: string
          host_id?: string | null
          id?: string
          locked?: boolean
          mute_on_join?: boolean
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          screen_share?: "everyone" | "hosts"
          started_at?: string | null
          starts_at?: string
          status?: "pending" | "approved" | "rejected" | "cancelled" | "live" | "ended"
          summary?: string
          summary_updated_at?: string | null
          summary_updated_by?: string | null
          title?: string
          updated_at?: string
          waiting_room?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "portal_meetings_host_id_fkey"
            columns: ["host_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_meetings_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_meetings_summary_updated_by_fkey"
            columns: ["summary_updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_message_reactions: {
        Row: {
          created_at: string
          emoji: string
          message_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          emoji: string
          message_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          emoji?: string
          message_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_message_reactions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "portal_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_message_reactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_messages: {
        Row: {
          attachments: NonNullable<Json>
          body: string
          conversation_id: string
          created_at: string
          deleted_at: string | null
          edited_at: string | null
          id: string
          kind: string
          mentions: string[]
          reply_to_id: string | null
          sender_id: string | null
          story_id: string | null
        }
        Insert: {
          attachments?: NonNullable<Json>
          body?: string
          conversation_id: string
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          kind?: string
          mentions?: string[]
          reply_to_id?: string | null
          sender_id?: string | null
          story_id?: string | null
        }
        Update: {
          attachments?: NonNullable<Json>
          body?: string
          conversation_id?: string
          created_at?: string
          deleted_at?: string | null
          edited_at?: string | null
          id?: string
          kind?: string
          mentions?: string[]
          reply_to_id?: string | null
          sender_id?: string | null
          story_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "portal_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "portal_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_messages_reply_to_id_fkey"
            columns: ["reply_to_id"]
            isOneToOne: false
            referencedRelation: "portal_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_messages_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "portal_stories"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_notifications: {
        Row: {
          actor_id: string | null
          change_request_id: string | null
          comment_id: string | null
          conversation_id: string | null
          created_at: string
          data: NonNullable<Json>
          department_id: string | null
          id: string
          kind: string
          meeting_id: string | null
          message_id: string | null
          post_id: string | null
          read_at: string | null
          story_id: string | null
          task_id: string | null
          user_id: string
        }
        Insert: {
          actor_id?: string | null
          change_request_id?: string | null
          comment_id?: string | null
          conversation_id?: string | null
          created_at?: string
          data?: NonNullable<Json>
          department_id?: string | null
          id?: string
          kind: string
          meeting_id?: string | null
          message_id?: string | null
          post_id?: string | null
          read_at?: string | null
          story_id?: string | null
          task_id?: string | null
          user_id: string
        }
        Update: {
          actor_id?: string | null
          change_request_id?: string | null
          comment_id?: string | null
          conversation_id?: string | null
          created_at?: string
          data?: NonNullable<Json>
          department_id?: string | null
          id?: string
          kind?: string
          meeting_id?: string | null
          message_id?: string | null
          post_id?: string | null
          read_at?: string | null
          story_id?: string | null
          task_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_notifications_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "portal_tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_notifications_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "portal_departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_notifications_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_notifications_change_request_id_fkey"
            columns: ["change_request_id"]
            isOneToOne: false
            referencedRelation: "profile_change_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_notifications_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "portal_post_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_notifications_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "portal_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_notifications_meeting_id_fkey"
            columns: ["meeting_id"]
            isOneToOne: false
            referencedRelation: "portal_meetings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_notifications_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "portal_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_notifications_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "portal_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_notifications_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "portal_stories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_poll_votes: {
        Row: {
          choice: number
          created_at: string
          post_id: string
          user_id: string
        }
        Insert: {
          choice: number
          created_at?: string
          post_id: string
          user_id: string
        }
        Update: {
          choice?: number
          created_at?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_poll_votes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "portal_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_poll_votes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_post_comments: {
        Row: {
          attachments: NonNullable<Json>
          author_id: string
          body: string
          created_at: string
          edited_at: string | null
          id: string
          mentions: string[]
          parent_id: string | null
          post_id: string
          updated_at: string
        }
        Insert: {
          attachments?: NonNullable<Json>
          author_id: string
          body?: string
          created_at?: string
          edited_at?: string | null
          id?: string
          mentions?: string[]
          parent_id?: string | null
          post_id: string
          updated_at?: string
        }
        Update: {
          attachments?: NonNullable<Json>
          author_id?: string
          body?: string
          created_at?: string
          edited_at?: string | null
          id?: string
          mentions?: string[]
          parent_id?: string | null
          post_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_post_comments_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_post_comments_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "portal_post_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_post_comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "portal_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_post_reactions: {
        Row: {
          created_at: string
          emoji: string
          post_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          emoji: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          emoji?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_post_reactions_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "portal_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_post_reactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_post_saves: {
        Row: {
          created_at: string
          post_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_post_saves_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "portal_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_post_saves_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_post_views: {
        Row: {
          post_id: string
          seen_at: string
          user_id: string
        }
        Insert: {
          post_id: string
          seen_at?: string
          user_id: string
        }
        Update: {
          post_id?: string
          seen_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_post_views_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "portal_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_post_views_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_posts: {
        Row: {
          attachments: NonNullable<Json>
          author_id: string
          background: number | null
          body: string
          created_at: string
          edited_at: string | null
          extra: NonNullable<Json>
          id: string
          kind: "post" | "announcement" | "poll" | "kudos"
          mentions: string[]
          pinned_at: string | null
          tagged: string[]
          updated_at: string
        }
        Insert: {
          attachments?: NonNullable<Json>
          author_id: string
          background?: number | null
          body?: string
          created_at?: string
          edited_at?: string | null
          extra?: NonNullable<Json>
          id?: string
          kind?: "post" | "announcement" | "poll" | "kudos"
          mentions?: string[]
          pinned_at?: string | null
          tagged?: string[]
          updated_at?: string
        }
        Update: {
          attachments?: NonNullable<Json>
          author_id?: string
          background?: number | null
          body?: string
          created_at?: string
          edited_at?: string | null
          extra?: NonNullable<Json>
          id?: string
          kind?: "post" | "announcement" | "poll" | "kudos"
          mentions?: string[]
          pinned_at?: string | null
          tagged?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_posts_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_projects: {
        Row: {
          color: string
          created_at: string
          created_by: string | null
          department_id: string
          description: string
          due_date: string | null
          id: string
          key: string
          labels: Json
          lead_id: string | null
          name: string
          sort_order: number
          status: string
          task_seq: number
          updated_at: string
        }
        Insert: {
          color?: string
          created_at?: string
          created_by?: string | null
          department_id: string
          description?: string
          due_date?: string | null
          id?: string
          key: string
          labels?: Json
          lead_id?: string | null
          name: string
          sort_order?: number
          status?: string
          task_seq?: number
          updated_at?: string
        }
        Update: {
          color?: string
          created_at?: string
          created_by?: string | null
          department_id?: string
          description?: string
          due_date?: string | null
          id?: string
          key?: string
          labels?: Json
          lead_id?: string | null
          name?: string
          sort_order?: number
          status?: string
          task_seq?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_projects_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_projects_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "portal_departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_projects_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_schedule_exceptions: {
        Row: {
          created_at: string
          created_by: string | null
          end_time: string | null
          id: string
          kind: string
          note: string
          start_time: string | null
          user_id: string
          work_date: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          end_time?: string | null
          id?: string
          kind: string
          note?: string
          start_time?: string | null
          user_id: string
          work_date: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          end_time?: string | null
          id?: string
          kind?: string
          note?: string
          start_time?: string | null
          user_id?: string
          work_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_schedule_exceptions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_schedule_exceptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_stories: {
        Row: {
          author_id: string
          background: number
          caption: string | null
          created_at: string
          expires_at: string
          id: string
          media_kind: string | null
          media_path: string | null
        }
        Insert: {
          author_id: string
          background?: number
          caption?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          media_kind?: string | null
          media_path?: string | null
        }
        Update: {
          author_id?: string
          background?: number
          caption?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          media_kind?: string | null
          media_path?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "portal_stories_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_story_views: {
        Row: {
          reaction: string | null
          story_id: string
          viewed_at: string
          viewer_id: string
        }
        Insert: {
          reaction?: string | null
          story_id: string
          viewed_at?: string
          viewer_id: string
        }
        Update: {
          reaction?: string | null
          story_id?: string
          viewed_at?: string
          viewer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_story_views_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "portal_stories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_story_views_viewer_id_fkey"
            columns: ["viewer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_task_activity: {
        Row: {
          actor_id: string | null
          created_at: string
          data: Json
          id: string
          kind: string
          task_id: string
        }
        Insert: {
          actor_id?: string | null
          created_at?: string
          data?: Json
          id?: string
          kind: string
          task_id: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          data?: Json
          id?: string
          kind?: string
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_task_activity_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_task_activity_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "portal_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_task_assignees: {
        Row: {
          assigned_by: string | null
          created_at: string
          task_id: string
          user_id: string
        }
        Insert: {
          assigned_by?: string | null
          created_at?: string
          task_id: string
          user_id: string
        }
        Update: {
          assigned_by?: string | null
          created_at?: string
          task_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_task_assignees_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_task_assignees_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "portal_tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_task_assignees_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_task_checklist: {
        Row: {
          body: string
          created_at: string
          done: boolean
          done_at: string | null
          done_by: string | null
          id: string
          sort_order: number
          task_id: string
        }
        Insert: {
          body: string
          created_at?: string
          done?: boolean
          done_at?: string | null
          done_by?: string | null
          id?: string
          sort_order?: number
          task_id: string
        }
        Update: {
          body?: string
          created_at?: string
          done?: boolean
          done_at?: string | null
          done_by?: string | null
          id?: string
          sort_order?: number
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_task_checklist_done_by_fkey"
            columns: ["done_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_task_checklist_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "portal_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_task_columns: {
        Row: {
          category: string
          created_at: string
          id: string
          name: string
          project_id: string
          sort_order: number
          wip_limit: number | null
        }
        Insert: {
          category: string
          created_at?: string
          id?: string
          name: string
          project_id: string
          sort_order?: number
          wip_limit?: number | null
        }
        Update: {
          category?: string
          created_at?: string
          id?: string
          name?: string
          project_id?: string
          sort_order?: number
          wip_limit?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "portal_task_columns_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "portal_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_task_comments: {
        Row: {
          attachments: Json
          author_id: string
          body: string
          created_at: string
          edited_at: string | null
          id: string
          task_id: string
        }
        Insert: {
          attachments?: Json
          author_id: string
          body?: string
          created_at?: string
          edited_at?: string | null
          id?: string
          task_id: string
        }
        Update: {
          attachments?: Json
          author_id?: string
          body?: string
          created_at?: string
          edited_at?: string | null
          id?: string
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_task_comments_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_task_comments_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "portal_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_task_submissions: {
        Row: {
          attachments: Json
          created_at: string
          id: string
          links: string[]
          note: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          submitted_by: string
          task_id: string
        }
        Insert: {
          attachments?: Json
          created_at?: string
          id?: string
          links?: string[]
          note?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          submitted_by: string
          task_id: string
        }
        Update: {
          attachments?: Json
          created_at?: string
          id?: string
          links?: string[]
          note?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          submitted_by?: string
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_task_submissions_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_task_submissions_submitted_by_fkey"
            columns: ["submitted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_task_submissions_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "portal_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_tasks: {
        Row: {
          attachments: Json
          column_id: string
          completed_at: string | null
          created_at: string
          created_by: string | null
          department_id: string
          description: string
          due_at: string | null
          due_notified_at: string | null
          estimate_minutes: number | null
          id: string
          labels: string[]
          number: number
          priority: string
          project_id: string
          sort_order: number
          start_date: string | null
          title: string
          updated_at: string
        }
        Insert: {
          attachments?: Json
          column_id: string
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          department_id: string
          description?: string
          due_at?: string | null
          due_notified_at?: string | null
          estimate_minutes?: number | null
          id?: string
          labels?: string[]
          number: number
          priority?: string
          project_id: string
          sort_order?: number
          start_date?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          attachments?: Json
          column_id?: string
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          department_id?: string
          description?: string
          due_at?: string | null
          due_notified_at?: string | null
          estimate_minutes?: number | null
          id?: string
          labels?: string[]
          number?: number
          priority?: string
          project_id?: string
          sort_order?: number
          start_date?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_tasks_column_id_fkey"
            columns: ["column_id"]
            isOneToOne: false
            referencedRelation: "portal_task_columns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_tasks_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "portal_departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_tasks_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "portal_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_unsent_messages: {
        Row: {
          attachments: NonNullable<Json>
          body: string
          conversation_id: string
          created_at: string
          edited_at: string | null
          id: string
          reply_to_id: string | null
          sender_id: string | null
          story_id: string | null
          unsent_at: string
        }
        Insert: {
          attachments?: Json
          body?: string
          conversation_id: string
          created_at: string
          edited_at?: string | null
          id: string
          reply_to_id?: string | null
          sender_id?: string | null
          story_id?: string | null
          unsent_at?: string
        }
        Update: {
          attachments?: Json
          body?: string
          conversation_id?: string
          created_at?: string
          edited_at?: string | null
          id?: string
          reply_to_id?: string | null
          sender_id?: string | null
          story_id?: string | null
          unsent_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_unsent_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "portal_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_unsent_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_work_messages: {
        Row: {
          attachments: Json
          author_id: string
          body: string
          created_at: string
          department_id: string
          id: string
        }
        Insert: {
          attachments?: Json
          author_id: string
          body?: string
          created_at?: string
          department_id: string
          id?: string
        }
        Update: {
          attachments?: Json
          author_id?: string
          body?: string
          created_at?: string
          department_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_work_messages_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_work_messages_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "portal_departments"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_work_presence: {
        Row: {
          camera_on: boolean
          in_room: boolean
          joined_at: string
          last_ping_at: string
          left_at: string | null
          session_id: string
          user_id: string
        }
        Insert: {
          camera_on?: boolean
          in_room?: boolean
          joined_at?: string
          last_ping_at?: string
          left_at?: string | null
          session_id: string
          user_id: string
        }
        Update: {
          camera_on?: boolean
          in_room?: boolean
          joined_at?: string
          last_ping_at?: string
          left_at?: string | null
          session_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_work_presence_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "portal_work_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_work_presence_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_work_recording_access: {
        Row: {
          created_at: string
          granted_by: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          granted_by?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          granted_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_work_recording_access_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_work_recording_access_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_work_recordings: {
        Row: {
          created_at: string
          department_id: string
          expires_at: string
          id: string
          mime: string
          path: string
          seconds: number
          session_id: string
          size_bytes: number
          started_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          department_id: string
          expires_at?: string
          id?: string
          mime: string
          path: string
          seconds: number
          session_id: string
          size_bytes: number
          started_at: string
          user_id: string
        }
        Update: {
          created_at?: string
          department_id?: string
          expires_at?: string
          id?: string
          mime?: string
          path?: string
          seconds?: number
          session_id?: string
          size_bytes?: number
          started_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_work_recordings_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "portal_departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_work_recordings_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "portal_work_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_work_recordings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_work_schedules: {
        Row: {
          created_at: string
          end_time: string
          id: string
          start_time: string
          time_zone: string
          updated_at: string
          updated_by: string | null
          user_id: string
          weekday: number
        }
        Insert: {
          created_at?: string
          end_time: string
          id?: string
          start_time: string
          time_zone?: string
          updated_at?: string
          updated_by?: string | null
          user_id: string
          weekday: number
        }
        Update: {
          created_at?: string
          end_time?: string
          id?: string
          start_time?: string
          time_zone?: string
          updated_at?: string
          updated_by?: string | null
          user_id?: string
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "portal_work_schedules_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_work_schedules_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_work_segments: {
        Row: {
          department_id: string
          end_reason: string | null
          ended_at: string | null
          id: string
          last_ping_at: string
          session_id: string
          started_at: string
          user_id: string
        }
        Insert: {
          department_id: string
          end_reason?: string | null
          ended_at?: string | null
          id?: string
          last_ping_at?: string
          session_id: string
          started_at?: string
          user_id: string
        }
        Update: {
          department_id?: string
          end_reason?: string | null
          ended_at?: string | null
          id?: string
          last_ping_at?: string
          session_id?: string
          started_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_work_segments_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "portal_departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_work_segments_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "portal_work_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_work_segments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_work_session_guests: {
        Row: {
          created_at: string
          invited_by: string | null
          session_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          invited_by?: string | null
          session_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          invited_by?: string | null
          session_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_work_session_guests_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_work_session_guests_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "portal_work_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_work_session_guests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_work_sessions: {
        Row: {
          created_at: string
          department_id: string
          ended_at: string | null
          ended_by: string | null
          host_id: string | null
          id: string
          started_at: string
          started_by: string | null
          status: string
          title: string
        }
        Insert: {
          created_at?: string
          department_id: string
          ended_at?: string | null
          ended_by?: string | null
          host_id?: string | null
          id?: string
          started_at?: string
          started_by?: string | null
          status?: string
          title?: string
        }
        Update: {
          created_at?: string
          department_id?: string
          ended_at?: string | null
          ended_by?: string | null
          host_id?: string | null
          id?: string
          started_at?: string
          started_by?: string | null
          status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_work_sessions_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "portal_departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_work_sessions_ended_by_fkey"
            columns: ["ended_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_work_sessions_host_id_fkey"
            columns: ["host_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_work_sessions_started_by_fkey"
            columns: ["started_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      positions: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_preset: boolean
          name: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_preset?: boolean
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_preset?: boolean
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      profile_change_requests: {
        Row: {
          changes: NonNullable<Json>
          created_at: string
          id: string
          note: string | null
          profile_id: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
        }
        Insert: {
          changes: NonNullable<Json>
          created_at?: string
          id?: string
          note?: string | null
          profile_id: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          changes?: NonNullable<Json>
          created_at?: string
          id?: string
          note?: string | null
          profile_id?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_change_requests_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profile_change_requests_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_path: string | null
          bio: string | null
          birth_date: string | null
          birth_place: string | null
          created_at: string
          department_id: string | null
          function_id: string | null
          email: string | null
          employee_code: string | null
          full_name: string | null
          gender: "male" | "female" | null
          id: string
          is_active: boolean
          is_owner: boolean
          join_date: string | null
          last_seen_at: string | null
          password_source: string | null
          password_updated_at: string | null
          permissions_override: string[] | null
          phone: string | null
          position_id: string | null
          rank: Database["public"]["Enums"]["portal_rank"]
          role: Database["public"]["Enums"]["app_role"]
          staff_role_id: string | null
          timezone: string | null
          updated_at: string
        }
        Insert: {
          avatar_path?: string | null
          bio?: string | null
          birth_date?: string | null
          birth_place?: string | null
          created_at?: string
          department_id?: string | null
          function_id?: string | null
          email?: string | null
          employee_code?: string | null
          full_name?: string | null
          gender?: "male" | "female" | null
          id: string
          is_active?: boolean
          is_owner?: boolean
          join_date?: string | null
          last_seen_at?: string | null
          password_source?: string | null
          password_updated_at?: string | null
          permissions_override?: string[] | null
          phone?: string | null
          position_id?: string | null
          rank?: Database["public"]["Enums"]["portal_rank"]
          role?: Database["public"]["Enums"]["app_role"]
          staff_role_id?: string | null
          timezone?: string | null
          updated_at?: string
        }
        Update: {
          avatar_path?: string | null
          bio?: string | null
          birth_date?: string | null
          birth_place?: string | null
          created_at?: string
          department_id?: string | null
          function_id?: string | null
          email?: string | null
          employee_code?: string | null
          full_name?: string | null
          gender?: "male" | "female" | null
          id?: string
          is_active?: boolean
          is_owner?: boolean
          join_date?: string | null
          last_seen_at?: string | null
          password_source?: string | null
          password_updated_at?: string | null
          permissions_override?: string[] | null
          phone?: string | null
          position_id?: string | null
          rank?: Database["public"]["Enums"]["portal_rank"]
          role?: Database["public"]["Enums"]["app_role"]
          staff_role_id?: string | null
          timezone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_function_id_fkey"
            columns: ["function_id"]
            isOneToOne: false
            referencedRelation: "portal_department_functions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "portal_departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_position_id_fkey"
            columns: ["position_id"]
            isOneToOne: false
            referencedRelation: "positions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_staff_role_id_fkey"
            columns: ["staff_role_id"]
            isOneToOne: false
            referencedRelation: "staff_roles"
            referencedColumns: ["id"]
          },
        ]
      }
      referrals: {
        Row: {
          code: string
          created_at: string
          purchase_bonus_at: string | null
          referee_id: string
          referrer_id: string
          signup_bonus_at: string | null
        }
        Insert: {
          code: string
          created_at?: string
          purchase_bonus_at?: string | null
          referee_id: string
          referrer_id: string
          signup_bonus_at?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          purchase_bonus_at?: string | null
          referee_id?: string
          referrer_id?: string
          signup_bonus_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "referrals_referee_id_fkey"
            columns: ["referee_id"]
            isOneToOne: true
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_referrer_id_fkey"
            columns: ["referrer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      request_messages: {
        Row: {
          body: string
          created_at: string
          id: string
          request_id: string
          sender_id: string | null
          sender_role: "customer" | "staff"
        }
        Insert: {
          body: string
          created_at?: string
          id?: string
          request_id: string
          sender_id?: string | null
          sender_role: "customer" | "staff"
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          request_id?: string
          sender_id?: string | null
          sender_role?: "customer" | "staff"
        }
        Relationships: [
          {
            foreignKeyName: "request_messages_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "shopping_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      reward_redemptions: {
        Row: {
          created_at: string
          customer_id: string
          id: string
          points: number
          reviewed_at: string | null
          reviewed_by: string | null
          reward_id: string | null
          reward_title: string
          staff_note: string | null
          status: string
          target_phone: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          customer_id: string
          id?: string
          points: number
          reviewed_at?: string | null
          reviewed_by?: string | null
          reward_id?: string | null
          reward_title: string
          staff_note?: string | null
          status?: string
          target_phone?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          customer_id?: string
          id?: string
          points?: number
          reviewed_at?: string | null
          reviewed_by?: string | null
          reward_id?: string | null
          reward_title?: string
          staff_note?: string | null
          status?: string
          target_phone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reward_redemptions_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reward_redemptions_reward_id_fkey"
            columns: ["reward_id"]
            isOneToOne: false
            referencedRelation: "rewards"
            referencedColumns: ["id"]
          },
        ]
      }
      rewards: {
        Row: {
          category: string
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          needs_phone: boolean
          points_cost: number
          sort_order: number
          stock: number | null
          title: string
          updated_at: string
        }
        Insert: {
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          needs_phone?: boolean
          points_cost: number
          sort_order?: number
          stock?: number | null
          title: string
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          needs_phone?: boolean
          points_cost?: number
          sort_order?: number
          stock?: number | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      shopping_requests: {
        Row: {
          accepted_at: string | null
          agreed_terms: boolean
          code: string
          completed_at: string | null
          created_at: string
          delivery_address: string | null
          destination_country: string
          domicile_city: string
          email: string | null
          full_name: string
          handover_method: Database["public"]["Enums"]["handover_method"]
          id: string
          items: NonNullable<Json>
          meetup_location: string | null
          notes: string | null
          origin_country: string
          paid_amount_idr: number | null
          paid_at: string | null
          photo_folder: string | null
          points_discount_idr: number
          points_used: number
          quote_valid_until: string | null
          quoted_total_idr: number | null
          shipping_method: Database["public"]["Enums"]["shipping_method"]
          staff_notes: string | null
          status: Database["public"]["Enums"]["request_status"]
          updated_at: string
          user_id: string | null
          wallet_used_idr: number
          whatsapp: string
        }
        Insert: {
          accepted_at?: string | null
          agreed_terms: boolean
          code: string
          completed_at?: string | null
          created_at?: string
          delivery_address?: string | null
          destination_country: string
          domicile_city: string
          email?: string | null
          full_name: string
          handover_method: Database["public"]["Enums"]["handover_method"]
          id?: string
          items: NonNullable<Json>
          meetup_location?: string | null
          notes?: string | null
          origin_country: string
          paid_amount_idr?: number | null
          paid_at?: string | null
          photo_folder?: string | null
          points_discount_idr?: number
          points_used?: number
          quote_valid_until?: string | null
          quoted_total_idr?: number | null
          shipping_method: Database["public"]["Enums"]["shipping_method"]
          staff_notes?: string | null
          status?: Database["public"]["Enums"]["request_status"]
          updated_at?: string
          user_id?: string | null
          wallet_used_idr?: number
          whatsapp: string
        }
        Update: {
          accepted_at?: string | null
          agreed_terms?: boolean
          code?: string
          completed_at?: string | null
          created_at?: string
          delivery_address?: string | null
          destination_country?: string
          domicile_city?: string
          email?: string | null
          full_name?: string
          handover_method?: Database["public"]["Enums"]["handover_method"]
          id?: string
          items?: NonNullable<Json>
          meetup_location?: string | null
          notes?: string | null
          origin_country?: string
          paid_amount_idr?: number | null
          paid_at?: string | null
          photo_folder?: string | null
          points_discount_idr?: number
          points_used?: number
          quote_valid_until?: string | null
          quoted_total_idr?: number | null
          shipping_method?: Database["public"]["Enums"]["shipping_method"]
          staff_notes?: string | null
          status?: Database["public"]["Enums"]["request_status"]
          updated_at?: string
          user_id?: string | null
          wallet_used_idr?: number
          whatsapp?: string
        }
        Relationships: [
          {
            foreignKeyName: "shopping_requests_destination_country_fkey"
            columns: ["destination_country"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "shopping_requests_origin_country_fkey"
            columns: ["origin_country"]
            isOneToOne: false
            referencedRelation: "countries"
            referencedColumns: ["code"]
          },
        ]
      }
      site_content: {
        Row: {
          created_at: string
          data: NonNullable<Json>
          key: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          data: NonNullable<Json>
          key: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          data?: NonNullable<Json>
          key?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      site_content_history: {
        Row: {
          created_at: string
          data: NonNullable<Json>
          id: string
          key: string
          saved_at: string
          saved_by: string | null
        }
        Insert: {
          created_at?: string
          data: NonNullable<Json>
          id?: string
          key: string
          saved_at: string
          saved_by?: string | null
        }
        Update: {
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          key?: string
          saved_at?: string
          saved_by?: string | null
        }
        Relationships: []
      }
      site_settings: {
        Row: {
          contact_email: string | null
          created_at: string
          facebook_url: string | null
          id: number
          instagram_url: string | null
          payment_instructions: string | null
          threads_url: string | null
          tiktok_url: string | null
          updated_at: string
          whatsapp: string | null
          youtube_url: string | null
        }
        Insert: {
          contact_email?: string | null
          created_at?: string
          facebook_url?: string | null
          id?: number
          instagram_url?: string | null
          payment_instructions?: string | null
          threads_url?: string | null
          tiktok_url?: string | null
          updated_at?: string
          whatsapp?: string | null
          youtube_url?: string | null
        }
        Update: {
          contact_email?: string | null
          created_at?: string
          facebook_url?: string | null
          id?: number
          instagram_url?: string | null
          payment_instructions?: string | null
          threads_url?: string | null
          tiktok_url?: string | null
          updated_at?: string
          whatsapp?: string | null
          youtube_url?: string | null
        }
        Relationships: []
      }
      staff_roles: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
          permissions: string[]
          sort_order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
          permissions?: string[]
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          permissions?: string[]
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      verification_codes: {
        Row: {
          attempts: number
          channel: string
          code_hash: string | null
          consumed_at: string | null
          created_at: string
          expires_at: string
          id: string
          target: string
          user_id: string
        }
        Insert: {
          attempts?: number
          channel: string
          code_hash?: string | null
          consumed_at?: string | null
          created_at?: string
          expires_at: string
          id?: string
          target: string
          user_id: string
        }
        Update: {
          attempts?: number
          channel?: string
          code_hash?: string | null
          consumed_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          target?: string
          user_id?: string
        }
        Relationships: []
      }
      wallet_entries: {
        Row: {
          amount_idr: number
          created_at: string
          created_by: string | null
          customer_id: string
          id: string
          kind: string
          note: string | null
          referee_id: string | null
          request_id: string | null
          topup_id: string | null
          withdrawal_id: string | null
        }
        Insert: {
          amount_idr: number
          created_at?: string
          created_by?: string | null
          customer_id: string
          id?: string
          kind: string
          note?: string | null
          referee_id?: string | null
          request_id?: string | null
          topup_id?: string | null
          withdrawal_id?: string | null
        }
        Update: {
          amount_idr?: number
          created_at?: string
          created_by?: string | null
          customer_id?: string
          id?: string
          kind?: string
          note?: string | null
          referee_id?: string | null
          request_id?: string | null
          topup_id?: string | null
          withdrawal_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "wallet_entries_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_entries_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "shopping_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_entries_topup_id_fkey"
            columns: ["topup_id"]
            isOneToOne: false
            referencedRelation: "wallet_topups"
            referencedColumns: ["id"]
          },
        ]
      }
      wallet_topups: {
        Row: {
          amount_idr: number
          code: string
          confirmed_amount_idr: number | null
          created_at: string
          customer_id: string
          id: string
          reviewed_at: string | null
          reviewed_by: string | null
          staff_note: string | null
          status: string
          updated_at: string
        }
        Insert: {
          amount_idr: number
          code: string
          confirmed_amount_idr?: number | null
          created_at?: string
          customer_id: string
          id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          staff_note?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount_idr?: number
          code?: string
          confirmed_amount_idr?: number | null
          created_at?: string
          customer_id?: string
          id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          staff_note?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallet_topups_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      withdrawal_requests: {
        Row: {
          account_name: string
          account_number: string
          amount_idr: number
          created_at: string
          customer_id: string
          id: string
          method: string
          provider: string
          reviewed_at: string | null
          reviewed_by: string | null
          staff_note: string | null
          status: string
          updated_at: string
        }
        Insert: {
          account_name: string
          account_number: string
          amount_idr: number
          created_at?: string
          customer_id: string
          id?: string
          method: string
          provider: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          staff_note?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          account_name?: string
          account_number?: string
          amount_idr?: number
          created_at?: string
          customer_id?: string
          id?: string
          method?: string
          provider?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          staff_note?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "withdrawal_requests_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_quote: {
        Args: {
          p_request_id: string
          p_use_points?: number
          p_use_wallet?: number
        }
        Returns: number
      }
      adjust_points: {
        Args: { p_customer: string; p_note: string; p_points: number }
        Returns: undefined
      }
      adjust_wallet: {
        Args: { p_amount: number; p_customer: string; p_note: string }
        Returns: undefined
      }
      apply_referral_code: { Args: { p_code: string }; Returns: string }
      cancel_topup: { Args: { p_id: string }; Returns: undefined }
      claim_guest_requests: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      convert_points: { Args: { p_points: number }; Returns: number }
      customer_loyalty: {
        Args: { p_customer: string }
        Returns: {
          has_completed_order: boolean
          points: number
          wallet_idr: number
        }[]
      }
      decline_quote: { Args: { p_request_id: string }; Returns: undefined }
      loyalty_overview: {
        Args: Record<PropertyKey, never>
        Returns: {
          points_outstanding: number
          referral_count: number
          wallet_outstanding_idr: number
        }[]
      }
      my_loyalty: {
        Args: Record<PropertyKey, never>
        Returns: {
          has_completed_order: boolean
          points: number
          referral_code: string
          wallet_idr: number
        }[]
      }
      my_referrals: {
        Args: Record<PropertyKey, never>
        Returns: {
          friend: string
          joined_at: string
          purchased: boolean
        }[]
      }
      portal_account_status: {
        Args: Record<PropertyKey, never>
        Returns: {
          has_assigned_password: boolean
          id: string
          last_sign_in_at: string
        }[]
      }
      portal_add_group_members: {
        Args: { p_conversation: string; p_members: string[] }
        Returns: undefined
      }
      portal_assigned_password: { Args: { p_id: string }; Returns: string }
      portal_attendance_refresh: {
        Args: { p_date: string; p_department: string }
        Returns: undefined
      }
      portal_attendance_review: {
        Args: { p_approve: boolean; p_ids: string[]; p_note: string }
        Returns: number
      }
      portal_cancel_profile_change: {
        Args: { p_request: string }
        Returns: undefined
      }
      portal_change_my_password: {
        Args: { p_current: string; p_new: string }
        Returns: undefined
      }
      portal_column_delete: {
        Args: { p_id: string; p_move_to: string | null }
        Returns: undefined
      }
      portal_column_move: {
        Args: { p_id: string; p_step: number }
        Returns: undefined
      }
      portal_column_save: {
        Args: { p_category: string; p_id: string | null; p_name: string; p_project: string | null; p_wip: number | null }
        Returns: string
      }
      portal_conversation_list: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          kind: string
          last_attachment_kind: string
          last_body: string
          last_deleted: boolean
          last_kind: string
          last_message_at: string
          last_sender_id: string
          member_count: number
          other_user_id: string
          title: string
          unread_count: number
        }[]
      }
      portal_create_account: {
        Args: {
          p_birth_date: string
          p_birth_place: string
          p_department_id: string
          p_email: string
          p_employee_code: string
          p_full_name: string
          p_gender: string
          p_join_date: string
          p_password: string
          p_permissions_override: string[]
          p_phone: string
          p_position_id: string
        }
        Returns: string
      }
      portal_create_group: {
        Args: { p_members: string[]; p_title: string }
        Returns: string
      }
      portal_delete_account: { Args: { p_id: string }; Returns: undefined }
      portal_leave_cancel: {
        Args: { p_id: string }
        Returns: undefined
      }
      portal_leave_request: {
        Args: { p_attachments: Json; p_end: string; p_kind: string; p_reason: string; p_start: string }
        Returns: string
      }
      portal_leave_review: {
        Args: { p_approve: boolean; p_id: string; p_note: string }
        Returns: undefined
      }
      portal_login_email: {
        Args: { p_login: string; p_password: string }
        Returns: string
      }
      portal_mark_read: { Args: { p_conversation: string }; Returns: undefined }
      portal_mark_seen: { Args: { p_posts: string[] }; Returns: undefined }
      portal_meet_admit: {
        Args: { p_admit: boolean; p_meeting: string; p_users: string[] }
        Returns: undefined
      }
      portal_meet_cancel: { Args: { p_meeting: string }; Returns: undefined }
      portal_meet_connect: {
        Args: { p_meeting: string }
        Returns: {
          can_share: boolean
          can_speak: boolean
          can_video: boolean
          code: string
          mute_on_join: boolean
          name: string
          role: string
          title: string
        }[]
      }
      portal_meet_create: {
        Args: {
          p_agenda: string
          p_chat_enabled: boolean
          p_ends_at: string
          p_members: string[]
          p_mute_on_join: boolean
          p_screen_share: string
          p_starts_at: string
          p_title: string
          p_waiting_room: boolean
        }
        Returns: string
      }
      portal_meet_end: { Args: { p_meeting: string }; Returns: undefined }
      portal_meet_guest_admit: {
        Args: { p_admit: boolean; p_guests: string[]; p_meeting: string }
        Returns: undefined
      }
      portal_meet_guest_connect: {
        Args: { p_guest: string; p_secret: string }
        Returns: {
          meeting_id: string
          mute_on_join: boolean
          name: string
          title: string
        }[]
      }
      portal_meet_guest_info: {
        Args: { p_token: string }
        Returns: {
          ends_at: string
          host_name: string
          starts_at: string
          status: string
          title: string
        }[]
      }
      portal_meet_guest_leave: {
        Args: { p_guest: string; p_secret: string }
        Returns: undefined
      }
      portal_meet_guest_link: {
        Args: { p_action: string; p_meeting: string }
        Returns: string
      }
      portal_meet_guest_remove: {
        Args: { p_guest: string; p_meeting: string }
        Returns: undefined
      }
      portal_meet_guest_request: {
        Args: { p_consent: boolean; p_email: string; p_name: string; p_token: string }
        Returns: {
          guest_id: string
          secret: string
        }[]
      }
      portal_meet_guest_status: {
        Args: { p_guest: string; p_secret: string }
        Returns: {
          ends_at: string
          meeting_status: string
          status: string
          title: string
        }[]
      }
      portal_meet_join: { Args: { p_meeting: string }; Returns: string }
      portal_meet_members: {
        Args: { p_add: string[]; p_meeting: string; p_remove: string[] }
        Returns: undefined
      }
      portal_meet_presence: {
        Args: { p_in_room: boolean; p_meeting: string }
        Returns: undefined
      }
      portal_meet_readmit: {
        Args: { p_meeting: string; p_user: string }
        Returns: undefined
      }
      portal_meet_record_cancel: {
        Args: { p_recording: string }
        Returns: undefined
      }
      portal_meet_record_consent: {
        Args: { p_accept: boolean; p_recording: string }
        Returns: undefined
      }
      portal_meet_record_delete: {
        Args: { p_recording: string }
        Returns: undefined
      }
      portal_meet_record_request: {
        Args: { p_meeting: string }
        Returns: string
      }
      portal_meet_record_segment: {
        Args: { p_path: string; p_recording: string; p_seconds: number }
        Returns: undefined
      }
      portal_meet_record_start: {
        Args: { p_mime: string; p_recording: string }
        Returns: undefined
      }
      portal_meet_record_stop: {
        Args: { p_recording: string }
        Returns: undefined
      }
      portal_meet_remove: {
        Args: { p_meeting: string; p_user: string }
        Returns: undefined
      }
      portal_meet_review: {
        Args: { p_approve: boolean; p_meeting: string; p_note: string }
        Returns: undefined
      }
      portal_meet_rsvp: {
        Args: { p_meeting: string; p_rsvp: string }
        Returns: undefined
      }
      portal_meet_save_summary: {
        Args: { p_meeting: string; p_summary: string }
        Returns: undefined
      }
      portal_meet_set_rights: {
        Args: {
          p_can_share: boolean
          p_can_speak: boolean
          p_can_video: boolean
          p_meeting: string
          p_user: string
        }
        Returns: undefined
      }
      portal_meet_set_role: {
        Args: { p_meeting: string; p_role: string; p_user: string }
        Returns: undefined
      }
      portal_meet_start: { Args: { p_meeting: string }; Returns: undefined }
      portal_meet_storage_grant: {
        Args: { p_grant: boolean; p_user: string }
        Returns: undefined
      }
      portal_meet_sweep: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      portal_meet_update: {
        Args: {
          p_agenda: string
          p_chat_enabled: boolean
          p_ends_at: string
          p_locked: boolean
          p_meeting: string
          p_mute_on_join: boolean
          p_screen_share: string
          p_starts_at: string
          p_title: string
          p_waiting_room: boolean
        }
        Returns: undefined
      }
      portal_open_direct: { Args: { p_other: string }; Returns: string }
      portal_pin_post: {
        Args: { p_pinned: boolean; p_post: string }
        Returns: undefined
      }
      portal_project_archive: {
        Args: { p_archived: boolean; p_id: string }
        Returns: undefined
      }
      portal_project_delete: {
        Args: { p_id: string }
        Returns: string[]
      }
      portal_project_save: {
        Args: { p_color: string; p_department: string; p_description: string; p_due_date: string | null; p_id: string | null; p_key: string; p_labels: Json; p_lead: string | null; p_name: string }
        Returns: string
      }
      portal_read_notifications: {
        Args: { p_ids: string[] }
        Returns: undefined
      }
      portal_remove_group_member: {
        Args: { p_conversation: string; p_user: string }
        Returns: undefined
      }
      portal_rename_group: {
        Args: { p_conversation: string; p_title: string }
        Returns: undefined
      }
      portal_request_profile_change: {
        Args: { p_changes: Json; p_note: string }
        Returns: string
      }
      portal_review_profile_change: {
        Args: { p_approve: boolean; p_note: string; p_request: string }
        Returns: undefined
      }
      portal_save_account: {
        Args: {
          p_bio: string
          p_birth_date: string
          p_birth_place: string
          p_department_id: string
          p_email: string
          p_employee_code: string
          p_full_name: string
          p_gender: string
          p_id: string
          p_join_date: string
          p_permissions_override: string[]
          p_phone: string
          p_position_id: string
        }
        Returns: undefined
      }
      portal_cancel_account_request: {
        Args: { p_id: string }
        Returns: undefined
      }
      portal_delete_department: { Args: { p_id: string }; Returns: undefined }
      portal_delete_function: { Args: { p_id: string }; Returns: undefined }
      portal_request_account: {
        Args: {
          p_birth_date: string
          p_birth_place: string
          p_email: string
          p_full_name: string
          p_gender: string
          p_join_date: string
          p_note: string
          p_phone: string
          p_position_name: string
        }
        Returns: string
      }
      portal_review_account_request: {
        Args: {
          p_approve: boolean
          p_id: string
          p_note: string
          p_password: string
        }
        Returns: string
      }
      portal_save_department: {
        Args: {
          p_description: string
          p_head: string
          p_id: string
          p_name: string
          p_permissions: string[]
          p_sort_order: number
        }
        Returns: string
      }
      portal_schedule_exception_delete: {
        Args: { p_id: string }
        Returns: undefined
      }
      portal_schedule_exception_save: {
        Args: { p_date: string; p_end: string | null; p_kind: string; p_note: string; p_start: string | null; p_user: string }
        Returns: undefined
      }
      portal_schedule_save: {
        Args: { p_days: Json; p_user: string; p_zone: string }
        Returns: undefined
      }
      portal_set_active: {
        Args: { p_active: boolean; p_id: string }
        Returns: undefined
      }
      portal_save_function: {
        Args: {
          p_department_id: string
          p_description: string
          p_id: string
          p_manager: string
          p_name: string
          p_permissions: string[]
        }
        Returns: string
      }
      portal_set_avatar: {
        Args: { p_id: string; p_path: string }
        Returns: undefined
      }
      portal_set_function: {
        Args: { p_function: string; p_id: string }
        Returns: undefined
      }
      portal_set_member_access: {
        Args: { p_id: string; p_permissions: string[] | null }
        Returns: undefined
      }
      portal_set_group_admin: {
        Args: { p_admin: boolean; p_conversation: string; p_user: string }
        Returns: undefined
      }
      portal_set_password: {
        Args: { p_id: string; p_password: string }
        Returns: undefined
      }
      portal_set_timezone: { Args: { p_timezone: string }; Returns: undefined }
      portal_task_assign: {
        Args: { p_id: string; p_users: string[] }
        Returns: undefined
      }
      portal_task_check_delete: {
        Args: { p_id: string }
        Returns: undefined
      }
      portal_task_check_save: {
        Args: { p_body: string | null; p_done: boolean | null; p_id: string | null; p_task: string | null }
        Returns: string
      }
      portal_task_comment: {
        Args: { p_attachments: Json; p_body: string; p_task: string }
        Returns: string
      }
      portal_task_comment_delete: {
        Args: { p_id: string }
        Returns: Json
      }
      portal_task_create: {
        Args: { p_assignees: string[]; p_attachments: Json; p_checklist: string[]; p_column: string | null; p_description: string; p_due_at: string | null; p_estimate_minutes: number | null; p_labels: string[]; p_priority: string; p_project: string; p_start_date: string | null; p_title: string }
        Returns: string
      }
      portal_task_delete: {
        Args: { p_id: string }
        Returns: string[]
      }
      portal_task_move: {
        Args: { p_column: string; p_id: string; p_sort: number }
        Returns: undefined
      }
      portal_task_review: {
        Args: { p_approve: boolean; p_note: string; p_submission: string }
        Returns: undefined
      }
      portal_task_submit: {
        Args: { p_attachments: Json; p_links: string[]; p_note: string; p_task: string }
        Returns: string
      }
      portal_task_update: {
        Args: { p_id: string; p_patch: Json }
        Returns: undefined
      }
      portal_touch: { Args: Record<PropertyKey, never>; Returns: undefined }
      portal_unsend_message: { Args: { p_message: string }; Returns: boolean }
      portal_unread_counts: {
        Args: Record<PropertyKey, never>
        Returns: {
          approvals: number
          chats: number
          notifications: number
        }[]
      }
      portal_vote: {
        Args: { p_choices: number[]; p_post: string }
        Returns: undefined
      }
      portal_work_clock: {
        Args: { p_on: boolean; p_session: string }
        Returns: string | null
      }
      portal_work_end: {
        Args: { p_session: string }
        Returns: undefined
      }
      portal_work_invite: {
        Args: { p_invite: boolean; p_session: string; p_user: string }
        Returns: undefined
      }
      portal_work_join: {
        Args: { p_session: string }
        Returns: Json
      }
      portal_work_leave: {
        Args: { p_session: string }
        Returns: undefined
      }
      portal_work_ping: {
        Args: { p_camera: boolean; p_session: string }
        Returns: string
      }
      portal_work_record_segment: {
        Args: { p_mime: string; p_path: string; p_seconds: number; p_session: string; p_size: number; p_started_at: string }
        Returns: string | null
      }
      portal_work_recording_grant: {
        Args: { p_grant: boolean; p_user: string }
        Returns: undefined
      }
      portal_work_recordings_expired: {
        Args: { p_limit: number }
        Returns: { id: string; path: string }[]
      }
      portal_work_recordings_forget: {
        Args: { p_ids: string[] }
        Returns: number
      }
      portal_work_set_title: {
        Args: { p_session: string; p_title: string }
        Returns: undefined
      }
      portal_work_start: {
        Args: { p_department: string; p_title: string | null }
        Returns: string
      }
      portal_work_take_host: {
        Args: { p_session: string }
        Returns: undefined
      }
      remove_my_phone: { Args: { p_phone_id: string }; Returns: undefined }
      request_topup: { Args: { p_amount: number }; Returns: string }
      request_withdrawal: {
        Args: {
          p_account_name: string
          p_account_number: string
          p_amount: number
          p_method: string
          p_provider: string
        }
        Returns: string
      }
      review_email_change: {
        Args: { p_approve: boolean; p_request_id: string }
        Returns: undefined
      }
      review_phone_change: {
        Args: { p_approve: boolean; p_request_id: string }
        Returns: undefined
      }
      review_topup: {
        Args: {
          p_amount?: number
          p_confirm: boolean
          p_id: string
          p_note?: string
        }
        Returns: undefined
      }
      review_withdrawal: {
        Args: { p_id: string; p_note?: string; p_paid: boolean }
        Returns: undefined
      }
      staff_directory: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          last_sign_in_at: string
        }[]
      }
    }
    Enums: {
      app_role: "admin" | "editor" | "viewer"
      handover_method: "delivery" | "meetup"
      portal_rank: "founder" | "cofounder" | "staff"
      request_status:
        | "new"
        | "discussing"
        | "quoted"
        | "accepted"
        | "paid"
        | "purchased"
        | "in_transit"
        | "arrived"
        | "completed"
        | "cancelled"
        | "rejected"
      shipping_method: "forwarder" | "handcarry"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type PublicSchema = Database["public"];

export type AppRole = PublicSchema["Enums"]["app_role"];
export type Profile = PublicSchema["Tables"]["profiles"]["Row"];
export type Country = PublicSchema["Tables"]["countries"]["Row"];
export type Customer = PublicSchema["Tables"]["customers"]["Row"];
export type CustomerPhone = PublicSchema["Tables"]["customer_phones"]["Row"];
export type CustomerAddress = PublicSchema["Tables"]["customer_addresses"]["Row"];
export type RequestMessage = PublicSchema["Tables"]["request_messages"]["Row"];
export type Inquiry = PublicSchema["Tables"]["inquiries"]["Row"];
export type InquiryReply = PublicSchema["Tables"]["inquiry_replies"]["Row"];
export type EmailChangeRequest = PublicSchema["Tables"]["email_change_requests"]["Row"];
export type PhoneChangeRequest = PublicSchema["Tables"]["phone_change_requests"]["Row"];
export type SiteSettings = PublicSchema["Tables"]["site_settings"]["Row"];
export type ShoppingRequest = PublicSchema["Tables"]["shopping_requests"]["Row"];
export type LoyaltySettings = PublicSchema["Tables"]["loyalty_settings"]["Row"];
export type WalletEntry = PublicSchema["Tables"]["wallet_entries"]["Row"];
export type PointEntry = PublicSchema["Tables"]["point_entries"]["Row"];
export type Referral = PublicSchema["Tables"]["referrals"]["Row"];
export type Reward = PublicSchema["Tables"]["rewards"]["Row"];
export type RewardRedemption = PublicSchema["Tables"]["reward_redemptions"]["Row"];
export type WithdrawalRequest = PublicSchema["Tables"]["withdrawal_requests"]["Row"];
export type WalletTopup = PublicSchema["Tables"]["wallet_topups"]["Row"];
export type StaffRole = PublicSchema["Tables"]["staff_roles"]["Row"];
export type PortalRank = PublicSchema["Enums"]["portal_rank"];
export type Position = PublicSchema["Tables"]["positions"]["Row"];
export type PortalDepartment = PublicSchema["Tables"]["portal_departments"]["Row"];
export type PortalDepartmentFunction = PublicSchema["Tables"]["portal_department_functions"]["Row"];
export type PortalAccountRequest = PublicSchema["Tables"]["portal_account_requests"]["Row"];
export type ProfileChangeRequest = PublicSchema["Tables"]["profile_change_requests"]["Row"];
export type PortalPost = PublicSchema["Tables"]["portal_posts"]["Row"];
export type PortalComment = PublicSchema["Tables"]["portal_post_comments"]["Row"];
export type PortalPostKind = PortalPost["kind"];
export type PortalPollVote = PublicSchema["Tables"]["portal_poll_votes"]["Row"];
export type Gender = NonNullable<Profile["gender"]>;
export type PortalStory = PublicSchema["Tables"]["portal_stories"]["Row"];
export type PortalStoryView = PublicSchema["Tables"]["portal_story_views"]["Row"];
export type PortalConversation = PublicSchema["Tables"]["portal_conversations"]["Row"];
export type PortalConversationMember = PublicSchema["Tables"]["portal_conversation_members"]["Row"];
export type PortalMessage = PublicSchema["Tables"]["portal_messages"]["Row"];
export type PortalUnsentMessage = PublicSchema["Tables"]["portal_unsent_messages"]["Row"];
export type PortalMessageReaction = PublicSchema["Tables"]["portal_message_reactions"]["Row"];
export type PortalNotification = PublicSchema["Tables"]["portal_notifications"]["Row"];
export type PortalMeeting = PublicSchema["Tables"]["portal_meetings"]["Row"];
export type PortalMeetingMember = PublicSchema["Tables"]["portal_meeting_members"]["Row"];
export type PortalMeetingMessage = PublicSchema["Tables"]["portal_meeting_messages"]["Row"];
export type PortalMeetingItem = PublicSchema["Tables"]["portal_meeting_items"]["Row"];
export type PortalMeetingRecording = PublicSchema["Tables"]["portal_meeting_recordings"]["Row"];
export type PortalMeetingConsent = PublicSchema["Tables"]["portal_meeting_consents"]["Row"];
export type PortalProject = PublicSchema["Tables"]["portal_projects"]["Row"];
export type PortalTaskColumn = PublicSchema["Tables"]["portal_task_columns"]["Row"];
export type PortalTask = PublicSchema["Tables"]["portal_tasks"]["Row"];
export type PortalTaskChecklistItem = PublicSchema["Tables"]["portal_task_checklist"]["Row"];
export type PortalTaskComment = PublicSchema["Tables"]["portal_task_comments"]["Row"];
export type PortalTaskSubmission = PublicSchema["Tables"]["portal_task_submissions"]["Row"];
export type PortalTaskActivity = PublicSchema["Tables"]["portal_task_activity"]["Row"];
export type PortalWorkMessage = PublicSchema["Tables"]["portal_work_messages"]["Row"];
export type PortalWorkSchedule = PublicSchema["Tables"]["portal_work_schedules"]["Row"];
export type PortalScheduleException = PublicSchema["Tables"]["portal_schedule_exceptions"]["Row"];
export type PortalLeaveRequest = PublicSchema["Tables"]["portal_leave_requests"]["Row"];
export type PortalAttendanceDay = PublicSchema["Tables"]["portal_attendance_days"]["Row"];
export type PortalWorkRecording = PublicSchema["Tables"]["portal_work_recordings"]["Row"];
export type RequestStatus = PublicSchema["Enums"]["request_status"];
export type ShippingMethod = PublicSchema["Enums"]["shipping_method"];
export type HandoverMethod = PublicSchema["Enums"]["handover_method"];

export const APP_ROLES: readonly AppRole[] = ["admin", "editor", "viewer"];
export const SHIPPING_METHODS: readonly ShippingMethod[] = ["forwarder", "handcarry"];
export const HANDOVER_METHODS: readonly HandoverMethod[] = ["delivery", "meetup"];

/** One item inside shopping_requests.items (jsonb). */
export type RequestItem = {
  name: string;
  url: string | null;
  /** Colour, size, model… */
  variant?: string | null;
  description: string | null;
  quantity: number;
  budget: string | null;
  /** Storage paths in bucket request-photos (1–5). Older requests have none. */
  photos?: string[];
};
