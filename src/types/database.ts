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
      customers: {
        Row: {
          address_line2: string | null;
          birth_date: string | null;
          birth_place: string | null;
          district: string | null;
          province: string | null;
          address: string | null;
          avatar_url: string | null;
          city: string | null;
          country_code: string | null;
          created_at: string;
          email: string | null;
          full_name: string | null;
          id: string;
          phone: string | null;
          postal_code: string | null;
          updated_at: string;
        };
        Insert: {
          address_line2?: string | null;
          birth_date?: string | null;
          birth_place?: string | null;
          district?: string | null;
          province?: string | null;
          address?: string | null;
          avatar_url?: string | null;
          city?: string | null;
          country_code?: string | null;
          created_at?: string;
          email?: string | null;
          full_name?: string | null;
          id: string;
          phone?: string | null;
          postal_code?: string | null;
          updated_at?: string;
        };
        Update: {
          address_line2?: string | null;
          birth_date?: string | null;
          birth_place?: string | null;
          district?: string | null;
          province?: string | null;
          address?: string | null;
          avatar_url?: string | null;
          city?: string | null;
          country_code?: string | null;
          created_at?: string;
          email?: string | null;
          full_name?: string | null;
          id?: string;
          phone?: string | null;
          postal_code?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "customers_country_code_fkey";
            columns: ["country_code"];
            isOneToOne: false;
            referencedRelation: "countries";
            referencedColumns: ["code"];
          },
        ];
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
      site_settings: {
        Row: {
          contact_email: string | null;
          created_at: string;
          facebook_url: string | null;
          id: number;
          instagram_url: string | null;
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
          tiktok_url?: string | null;
          updated_at?: string;
          whatsapp?: string | null;
          youtube_url?: string | null;
        };
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: { [_ in never]: never };
    Enums: {
      app_role: "admin" | "editor" | "viewer";
      handover_method: "delivery" | "meetup";
      request_status:
        | "new"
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
  description: string | null;
  quantity: number;
  budget: string | null;
};
