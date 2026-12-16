// Generated from Supabase (project: Globeli Indonesia Platform, used by Borderlink).
// Regenerate after every schema change. Keep the helper exports at the bottom.

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "17.1";
  };
  public: {
    Tables: {
      access_settings: {
        Row: { created_at: string; id: number; staff_email_domain: string | null; updated_at: string };
        Insert: { created_at?: string; id?: number; staff_email_domain?: string | null; updated_at?: string };
        Update: { created_at?: string; id?: number; staff_email_domain?: string | null; updated_at?: string };
        Relationships: [];
      };
      countries: {
        Row: {
          code: string;
          created_at: string;
          currency: string;
          is_active: boolean;
          name: string;
          sort_order: number;
          updated_at: string;
        };
        Insert: {
          code: string;
          created_at?: string;
          currency: string;
          is_active?: boolean;
          name: string;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          code?: string;
          created_at?: string;
          currency?: string;
          is_active?: boolean;
          name?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      customer_addresses: {
        Row: {
          address: string;
          address_line2: string | null;
          city: string | null;
          country_code: string;
          created_at: string;
          customer_id: string;
          district: string | null;
          id: string;
          is_default: boolean;
          label: string;
          postal_code: string;
          province: string | null;
          recipient_name: string;
          updated_at: string;
        };
        Insert: {
          address: string;
          address_line2?: string | null;
          city?: string | null;
          country_code: string;
          created_at?: string;
          customer_id: string;
          district?: string | null;
          id?: string;
          is_default?: boolean;
          label: string;
          postal_code: string;
          province?: string | null;
          recipient_name: string;
          updated_at?: string;
        };
        Update: {
          address?: string;
          address_line2?: string | null;
          city?: string | null;
          country_code?: string;
          created_at?: string;
          customer_id?: string;
          district?: string | null;
          id?: string;
          is_default?: boolean;
          label?: string;
          postal_code?: string;
          province?: string | null;
          recipient_name?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "customer_addresses_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
        ];
      };
      customer_phones: {
        Row: {
          created_at: string;
          customer_id: string;
          id: string;
          is_primary: boolean;
          phone: string;
          updated_at: string;
          verified_at: string | null;
        };
        Insert: {
          created_at?: string;
          customer_id: string;
          id?: string;
          is_primary?: boolean;
          phone: string;
          updated_at?: string;
          verified_at?: string | null;
        };
        Update: {
          created_at?: string;
          customer_id?: string;
          id?: string;
          is_primary?: boolean;
          phone?: string;
          updated_at?: string;
          verified_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "customer_phones_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
        ];
      };
      customers: {
        Row: {
          gender: "male" | "female" | null;
          referral_code: string | null;
          signup_email: string | null;
          signup_provider: string | null;
          avatar_url: string | null;
          bio: string | null;
          birth_date: string | null;
          birth_place: string | null;
          created_at: string;
          email: string | null;
          email_verified_at: string | null;
          full_name: string | null;
          id: string;
          profile_completed_at: string | null;
          updated_at: string;
        };
        Insert: {
          gender?: "male" | "female" | null;
          referral_code?: string | null;
          signup_email?: string | null;
          signup_provider?: string | null;
          avatar_url?: string | null;
          bio?: string | null;
          birth_date?: string | null;
          birth_place?: string | null;
          created_at?: string;
          email?: string | null;
          email_verified_at?: string | null;
          full_name?: string | null;
          id: string;
          profile_completed_at?: string | null;
          updated_at?: string;
        };
        Update: {
          gender?: "male" | "female" | null;
          referral_code?: string | null;
          signup_email?: string | null;
          signup_provider?: string | null;
          avatar_url?: string | null;
          bio?: string | null;
          birth_date?: string | null;
          birth_place?: string | null;
          created_at?: string;
          email?: string | null;
          email_verified_at?: string | null;
          full_name?: string | null;
          id?: string;
          profile_completed_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      loyalty_settings: {
        Row: {
          created_at: string;
          id: number;
          idr_per_point: number;
          min_withdrawal_idr: number;
          points_enabled: boolean;
          referral_enabled: boolean;
          min_points_to_convert: number;
          point_value_idr: number;
          referral_purchase_bonus_points: number;
          signup_bonus_points: number;
          topup_max_idr: number;
          topup_min_idr: number;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          id?: number;
          idr_per_point?: number;
          min_withdrawal_idr?: number;
          points_enabled?: boolean;
          referral_enabled?: boolean;
          min_points_to_convert?: number;
          point_value_idr?: number;
          referral_purchase_bonus_points?: number;
          signup_bonus_points?: number;
          topup_max_idr?: number;
          topup_min_idr?: number;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: number;
          idr_per_point?: number;
          min_withdrawal_idr?: number;
          points_enabled?: boolean;
          referral_enabled?: boolean;
          min_points_to_convert?: number;
          point_value_idr?: number;
          referral_purchase_bonus_points?: number;
          signup_bonus_points?: number;
          topup_max_idr?: number;
          topup_min_idr?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      point_entries: {
        Row: {
          created_at: string;
          created_by: string | null;
          customer_id: string;
          id: string;
          kind: string;
          note: string | null;
          points: number;
          redemption_id: string | null;
          referee_id: string | null;
          request_id: string | null;
        };
        Insert: {
          created_at?: string;
          created_by?: string | null;
          customer_id: string;
          id?: string;
          kind: string;
          note?: string | null;
          points: number;
          redemption_id?: string | null;
          referee_id?: string | null;
          request_id?: string | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          customer_id?: string;
          id?: string;
          kind?: string;
          note?: string | null;
          points?: number;
          redemption_id?: string | null;
          referee_id?: string | null;
          request_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "point_entries_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "point_entries_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "shopping_requests";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          email: string | null;
          full_name: string | null;
          id: string;
          is_owner: boolean;
          role: Database["public"]["Enums"]["app_role"];
          staff_role_id: string | null;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          email?: string | null;
          full_name?: string | null;
          id: string;
          is_owner?: boolean;
          role?: Database["public"]["Enums"]["app_role"];
          staff_role_id?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          email?: string | null;
          full_name?: string | null;
          id?: string;
          is_owner?: boolean;
          role?: Database["public"]["Enums"]["app_role"];
          staff_role_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "profiles_staff_role_id_fkey";
            columns: ["staff_role_id"];
            isOneToOne: false;
            referencedRelation: "staff_roles";
            referencedColumns: ["id"];
          },
        ];
      };
      reward_redemptions: {
        Row: {
          created_at: string;
          customer_id: string;
          id: string;
          points: number;
          reviewed_at: string | null;
          reviewed_by: string | null;
          reward_id: string | null;
          reward_title: string;
          staff_note: string | null;
          status: string;
          target_phone: string | null;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          customer_id: string;
          id?: string;
          points: number;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          reward_id?: string | null;
          reward_title: string;
          staff_note?: string | null;
          status?: string;
          target_phone?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          customer_id?: string;
          id?: string;
          points?: number;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          reward_id?: string | null;
          reward_title?: string;
          staff_note?: string | null;
          status?: string;
          target_phone?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reward_redemptions_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reward_redemptions_reward_id_fkey";
            columns: ["reward_id"];
            isOneToOne: false;
            referencedRelation: "rewards";
            referencedColumns: ["id"];
          },
        ];
      };
      rewards: {
        Row: {
          category: string;
          created_at: string;
          description: string | null;
          id: string;
          is_active: boolean;
          needs_phone: boolean;
          points_cost: number;
          sort_order: number;
          stock: number | null;
          title: string;
          updated_at: string;
        };
        Insert: {
          category?: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          is_active?: boolean;
          needs_phone?: boolean;
          points_cost: number;
          sort_order?: number;
          stock?: number | null;
          title: string;
          updated_at?: string;
        };
        Update: {
          category?: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          is_active?: boolean;
          needs_phone?: boolean;
          points_cost?: number;
          sort_order?: number;
          stock?: number | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      shopping_requests: {
        Row: {
          wallet_used_idr: number;
          points_used: number;
          points_discount_idr: number;
          paid_amount_idr: number | null;
          accepted_at: string | null;
          paid_at: string | null;
          completed_at: string | null;
          agreed_terms: boolean;
          code: string;
          created_at: string;
          delivery_address: string | null;
          destination_country: string;
          domicile_city: string;
          email: string | null;
          full_name: string;
          handover_method: Database["public"]["Enums"]["handover_method"];
          id: string;
          items: NonNullable<Json>;
          meetup_location: string | null;
          notes: string | null;
          origin_country: string;
          quote_valid_until: string | null;
          quoted_total_idr: number | null;
          shipping_method: Database["public"]["Enums"]["shipping_method"];
          staff_notes: string | null;
          status: Database["public"]["Enums"]["request_status"];
          updated_at: string;
          user_id: string | null;
          photo_folder: string | null;
          whatsapp: string;
        };
        Insert: {
          wallet_used_idr?: number;
          points_used?: number;
          points_discount_idr?: number;
          paid_amount_idr?: number | null;
          accepted_at?: string | null;
          paid_at?: string | null;
          completed_at?: string | null;
          agreed_terms: boolean;
          code: string;
          created_at?: string;
          delivery_address?: string | null;
          destination_country: string;
          domicile_city: string;
          email?: string | null;
          full_name: string;
          handover_method: Database["public"]["Enums"]["handover_method"];
          id?: string;
          items: NonNullable<Json>;
          meetup_location?: string | null;
          notes?: string | null;
          origin_country: string;
          quote_valid_until?: string | null;
          quoted_total_idr?: number | null;
          shipping_method: Database["public"]["Enums"]["shipping_method"];
          staff_notes?: string | null;
          status?: Database["public"]["Enums"]["request_status"];
          updated_at?: string;
          user_id?: string | null;
          photo_folder?: string | null;
          whatsapp: string;
        };
        Update: {
          wallet_used_idr?: number;
          points_used?: number;
          points_discount_idr?: number;
          paid_amount_idr?: number | null;
          accepted_at?: string | null;
          paid_at?: string | null;
          completed_at?: string | null;
          agreed_terms?: boolean;
          code?: string;
          created_at?: string;
          delivery_address?: string | null;
          destination_country?: string;
          domicile_city?: string;
          email?: string | null;
          full_name?: string;
          handover_method?: Database["public"]["Enums"]["handover_method"];
          id?: string;
          items?: NonNullable<Json>;
          meetup_location?: string | null;
          notes?: string | null;
          origin_country?: string;
          quote_valid_until?: string | null;
          quoted_total_idr?: number | null;
          shipping_method?: Database["public"]["Enums"]["shipping_method"];
          staff_notes?: string | null;
          status?: Database["public"]["Enums"]["request_status"];
          updated_at?: string;
          user_id?: string | null;
          photo_folder?: string | null;
          whatsapp?: string;
        };
        Relationships: [
          {
            foreignKeyName: "shopping_requests_destination_country_fkey";
            columns: ["destination_country"];
            isOneToOne: false;
            referencedRelation: "countries";
            referencedColumns: ["code"];
          },
          {
            foreignKeyName: "shopping_requests_origin_country_fkey";
            columns: ["origin_country"];
            isOneToOne: false;
            referencedRelation: "countries";
            referencedColumns: ["code"];
          },
        ];
      };
      inquiries: {
        Row: {
          contact: string;
          contact_channel: "email" | "whatsapp";
          created_at: string;
          full_name: string;
          id: string;
          message: string;
          page_path: string | null;
          staff_notes: string | null;
          status: "new" | "in_progress" | "closed";
          updated_at: string;
          user_id: string | null;
        };
        Insert: {
          contact: string;
          contact_channel: "email" | "whatsapp";
          created_at?: string;
          full_name: string;
          id?: string;
          message: string;
          page_path?: string | null;
          staff_notes?: string | null;
          status?: "new" | "in_progress" | "closed";
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          contact?: string;
          contact_channel?: "email" | "whatsapp";
          created_at?: string;
          full_name?: string;
          id?: string;
          message?: string;
          page_path?: string | null;
          staff_notes?: string | null;
          status?: "new" | "in_progress" | "closed";
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [];
      };
      inquiry_replies: {
        Row: {
          body: string;
          channel: "email" | "whatsapp" | "note";
          created_at: string;
          id: string;
          inquiry_id: string;
          staff_id: string | null;
        };
        Insert: {
          body: string;
          channel: "email" | "whatsapp" | "note";
          created_at?: string;
          id?: string;
          inquiry_id: string;
          staff_id?: string | null;
        };
        Update: {
          body?: string;
          channel?: "email" | "whatsapp" | "note";
          created_at?: string;
          id?: string;
          inquiry_id?: string;
          staff_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "inquiry_replies_inquiry_id_fkey";
            columns: ["inquiry_id"];
            isOneToOne: false;
            referencedRelation: "inquiries";
            referencedColumns: ["id"];
          },
        ];
      };
      customer_credentials: {
        Row: {
          created_at: string;
          customer_id: string;
          failed_attempts: number;
          locked_until: string | null;
          password_changed_at: string;
          password_hash: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          customer_id: string;
          failed_attempts?: number;
          locked_until?: string | null;
          password_changed_at?: string;
          password_hash: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          customer_id?: string;
          failed_attempts?: number;
          locked_until?: string | null;
          password_changed_at?: string;
          password_hash?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      phone_change_requests: {
        Row: {
          created_at: string;
          customer_id: string;
          id: string;
          new_phone: string;
          old_phone: string;
          phone_id: string | null;
          reason: string | null;
          reviewed_at: string | null;
          reviewed_by: string | null;
          status: "pending" | "approved" | "rejected";
          updated_at: string;
          verified_at: string | null;
        };
        Insert: {
          created_at?: string;
          customer_id: string;
          id?: string;
          new_phone: string;
          old_phone: string;
          phone_id?: string | null;
          reason?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: "pending" | "approved" | "rejected";
          updated_at?: string;
          verified_at?: string | null;
        };
        Update: {
          created_at?: string;
          customer_id?: string;
          id?: string;
          new_phone?: string;
          old_phone?: string;
          phone_id?: string | null;
          reason?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: "pending" | "approved" | "rejected";
          updated_at?: string;
          verified_at?: string | null;
        };
        Relationships: [];
      };
      email_change_requests: {
        Row: {
          created_at: string;
          customer_id: string;
          id: string;
          new_email: string;
          old_email: string | null;
          reason: string | null;
          reviewed_at: string | null;
          reviewed_by: string | null;
          status: "pending" | "approved" | "rejected";
          verified_at: string | null;
        };
        Insert: {
          created_at?: string;
          customer_id: string;
          id?: string;
          new_email: string;
          old_email?: string | null;
          reason?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: "pending" | "approved" | "rejected";
          verified_at?: string | null;
        };
        Update: {
          created_at?: string;
          customer_id?: string;
          id?: string;
          new_email?: string;
          old_email?: string | null;
          reason?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: "pending" | "approved" | "rejected";
          verified_at?: string | null;
        };
        Relationships: [];
      };
      referrals: {
        Row: {
          code: string;
          created_at: string;
          purchase_bonus_at: string | null;
          referee_id: string;
          referrer_id: string;
          signup_bonus_at: string | null;
        };
        Insert: {
          code: string;
          created_at?: string;
          purchase_bonus_at?: string | null;
          referee_id: string;
          referrer_id: string;
          signup_bonus_at?: string | null;
        };
        Update: {
          code?: string;
          created_at?: string;
          purchase_bonus_at?: string | null;
          referee_id?: string;
          referrer_id?: string;
          signup_bonus_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "referrals_referee_id_fkey";
            columns: ["referee_id"];
            isOneToOne: true;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "referrals_referrer_id_fkey";
            columns: ["referrer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
        ];
      };
      request_messages: {
        Row: {
          body: string;
          created_at: string;
          id: string;
          request_id: string;
          sender_id: string | null;
          sender_role: "customer" | "staff";
        };
        Insert: {
          body: string;
          created_at?: string;
          id?: string;
          request_id: string;
          sender_id?: string | null;
          sender_role: "customer" | "staff";
        };
        Update: {
          body?: string;
          created_at?: string;
          id?: string;
          request_id?: string;
          sender_id?: string | null;
          sender_role?: "customer" | "staff";
        };
        Relationships: [];
      };
      site_content: {
        Row: { created_at: string; data: Json; key: string; updated_at: string; updated_by: string | null };
        Insert: { created_at?: string; data: Json; key: string; updated_at?: string; updated_by?: string | null };
        Update: { created_at?: string; data?: Json; key?: string; updated_at?: string; updated_by?: string | null };
        Relationships: [];
      };
      site_content_history: {
        Row: { created_at: string; data: Json; id: string; key: string; saved_at: string; saved_by: string | null };
        Insert: { created_at?: string; data: Json; id?: string; key: string; saved_at: string; saved_by?: string | null };
        Update: { created_at?: string; data?: Json; id?: string; key?: string; saved_at?: string; saved_by?: string | null };
        Relationships: [];
      };
      staff_roles: {
        Row: {
          created_at: string;
          description: string | null;
          id: string;
          name: string;
          permissions: string[];
          sort_order: number;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          description?: string | null;
          id?: string;
          name: string;
          permissions?: string[];
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          description?: string | null;
          id?: string;
          name?: string;
          permissions?: string[];
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      site_settings: {
        Row: {
          contact_email: string | null;
          created_at: string;
          facebook_url: string | null;
          id: number;
          instagram_url: string | null;
          threads_url: string | null;
          payment_instructions: string | null;
          tiktok_url: string | null;
          updated_at: string;
          whatsapp: string | null;
          youtube_url: string | null;
        };
        Insert: {
          contact_email?: string | null;
          created_at?: string;
          facebook_url?: string | null;
          id?: number;
          instagram_url?: string | null;
          threads_url?: string | null;
          payment_instructions?: string | null;
          tiktok_url?: string | null;
          updated_at?: string;
          whatsapp?: string | null;
          youtube_url?: string | null;
        };
        Update: {
          contact_email?: string | null;
          created_at?: string;
          facebook_url?: string | null;
          id?: number;
          instagram_url?: string | null;
          threads_url?: string | null;
          payment_instructions?: string | null;
          tiktok_url?: string | null;
          updated_at?: string;
          whatsapp?: string | null;
          youtube_url?: string | null;
        };
        Relationships: [];
      };
      verification_codes: {
        Row: {
          attempts: number;
          channel: string;
          code_hash: string | null;
          consumed_at: string | null;
          created_at: string;
          expires_at: string;
          id: string;
          target: string;
          user_id: string;
        };
        Insert: {
          attempts?: number;
          channel: string;
          code_hash?: string | null;
          consumed_at?: string | null;
          created_at?: string;
          expires_at: string;
          id?: string;
          target: string;
          user_id: string;
        };
        Update: {
          attempts?: number;
          channel?: string;
          code_hash?: string | null;
          consumed_at?: string | null;
          created_at?: string;
          expires_at?: string;
          id?: string;
          target?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      wallet_entries: {
        Row: {
          amount_idr: number;
          created_at: string;
          created_by: string | null;
          customer_id: string;
          id: string;
          kind: string;
          note: string | null;
          referee_id: string | null;
          request_id: string | null;
          topup_id: string | null;
          withdrawal_id: string | null;
        };
        Insert: {
          amount_idr: number;
          created_at?: string;
          created_by?: string | null;
          customer_id: string;
          id?: string;
          kind: string;
          note?: string | null;
          referee_id?: string | null;
          request_id?: string | null;
          topup_id?: string | null;
          withdrawal_id?: string | null;
        };
        Update: {
          amount_idr?: number;
          created_at?: string;
          created_by?: string | null;
          customer_id?: string;
          id?: string;
          kind?: string;
          note?: string | null;
          referee_id?: string | null;
          request_id?: string | null;
          topup_id?: string | null;
          withdrawal_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "wallet_entries_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "wallet_entries_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "shopping_requests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "wallet_entries_topup_id_fkey";
            columns: ["topup_id"];
            isOneToOne: false;
            referencedRelation: "wallet_topups";
            referencedColumns: ["id"];
          },
        ];
      };
      wallet_topups: {
        Row: {
          amount_idr: number;
          code: string;
          confirmed_amount_idr: number | null;
          created_at: string;
          customer_id: string;
          id: string;
          reviewed_at: string | null;
          reviewed_by: string | null;
          staff_note: string | null;
          status: string;
          updated_at: string;
        };
        Insert: {
          amount_idr: number;
          code: string;
          confirmed_amount_idr?: number | null;
          created_at?: string;
          customer_id: string;
          id?: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          staff_note?: string | null;
          status?: string;
          updated_at?: string;
        };
        Update: {
          amount_idr?: number;
          code?: string;
          confirmed_amount_idr?: number | null;
          created_at?: string;
          customer_id?: string;
          id?: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          staff_note?: string | null;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "wallet_topups_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
        ];
      };
      withdrawal_requests: {
        Row: {
          account_name: string;
          account_number: string;
          amount_idr: number;
          created_at: string;
          customer_id: string;
          id: string;
          method: string;
          provider: string;
          reviewed_at: string | null;
          reviewed_by: string | null;
          staff_note: string | null;
          status: string;
          updated_at: string;
        };
        Insert: {
          account_name: string;
          account_number: string;
          amount_idr: number;
          created_at?: string;
          customer_id: string;
          id?: string;
          method: string;
          provider: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          staff_note?: string | null;
          status?: string;
          updated_at?: string;
        };
        Update: {
          account_name?: string;
          account_number?: string;
          amount_idr?: number;
          created_at?: string;
          customer_id?: string;
          id?: string;
          method?: string;
          provider?: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          staff_note?: string | null;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "withdrawal_requests_customer_id_fkey";
            columns: ["customer_id"];
            isOneToOne: false;
            referencedRelation: "customers";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      accept_quote: { Args: { p_request_id: string; p_use_points?: number; p_use_wallet?: number }; Returns: number };
      adjust_points: { Args: { p_customer: string; p_note: string; p_points: number }; Returns: undefined };
      adjust_wallet: { Args: { p_amount: number; p_customer: string; p_note: string }; Returns: undefined };
      apply_referral_code: { Args: { p_code: string }; Returns: string };
      cancel_topup: { Args: { p_id: string }; Returns: undefined };
      claim_guest_requests: { Args: Record<PropertyKey, never>; Returns: number };
      convert_points: { Args: { p_points: number }; Returns: number };
      customer_loyalty: {
        Args: { p_customer: string };
        Returns: { has_completed_order: boolean; points: number; wallet_idr: number }[];
      };
      decline_quote: { Args: { p_request_id: string }; Returns: undefined };
      loyalty_overview: {
        Args: Record<PropertyKey, never>;
        Returns: { points_outstanding: number; referral_count: number; wallet_outstanding_idr: number }[];
      };
      my_loyalty: {
        Args: Record<PropertyKey, never>;
        Returns: {
          has_completed_order: boolean;
          points: number;
          referral_code: string;
          wallet_idr: number;
        }[];
      };
      my_referrals: {
        Args: Record<PropertyKey, never>;
        Returns: { friend: string; joined_at: string; purchased: boolean }[];
      };
      request_topup: { Args: { p_amount: number }; Returns: string };
      request_withdrawal: {
        Args: { p_account_name: string; p_account_number: string; p_amount: number; p_method: string; p_provider: string };
        Returns: string;
      };
      review_email_change: { Args: { p_request_id: string; p_approve: boolean }; Returns: undefined };
      review_phone_change: { Args: { p_request_id: string; p_approve: boolean }; Returns: undefined };
      remove_my_phone: { Args: { p_phone_id: string }; Returns: undefined };
      review_topup: {
        Args: { p_amount?: number; p_confirm: boolean; p_id: string; p_note?: string };
        Returns: undefined;
      };
      review_withdrawal: { Args: { p_id: string; p_note?: string; p_paid: boolean }; Returns: undefined };
      staff_directory: { Args: Record<PropertyKey, never>; Returns: { id: string; last_sign_in_at: string | null }[] };
    };
    Enums: {
      app_role: "admin" | "editor" | "viewer";
      handover_method: "delivery" | "meetup";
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
        | "rejected";
      shipping_method: "forwarder" | "handcarry";
    };
    CompositeTypes: { [_ in never]: never };
  };
};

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
