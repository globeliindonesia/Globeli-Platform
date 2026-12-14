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
      profiles: {
        Row: {
          created_at: string;
          email: string | null;
          full_name: string | null;
          id: string;
          role: Database["public"]["Enums"]["app_role"];
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          email?: string | null;
          full_name?: string | null;
          id: string;
          role?: Database["public"]["Enums"]["app_role"];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          email?: string | null;
          full_name?: string | null;
          id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          updated_at?: string;
        };
        Relationships: [];
      };
      shopping_requests: {
        Row: {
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
        };
        Relationships: [];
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
      site_settings: {
        Row: {
          contact_email: string | null;
          created_at: string;
          facebook_url: string | null;
          id: number;
          instagram_url: string | null;
          threads_url: string | null;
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
    };
    Views: { [_ in never]: never };
    Functions: {
      claim_guest_requests: { Args: Record<PropertyKey, never>; Returns: number };
      review_email_change: { Args: { p_request_id: string; p_approve: boolean }; Returns: undefined };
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
export type SiteSettings = PublicSchema["Tables"]["site_settings"]["Row"];
export type ShoppingRequest = PublicSchema["Tables"]["shopping_requests"]["Row"];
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
