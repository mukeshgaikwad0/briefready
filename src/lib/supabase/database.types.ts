/**
 * Hand-maintained TypeScript definitions matching supabase/migrations/0001..0004.
 * Replace with `supabase gen types typescript --linked` once connected to a hosted project.
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type OrgRole = "owner" | "admin" | "manager" | "member" | "viewer";
export type RequestStatus =
  | "new"
  | "analyzing"
  | "needs_review"
  | "awaiting_client"
  | "brief_ready"
  | "conflict"
  | "approved"
  | "converted"
  | "archived";
export type RequestPriority = "low" | "normal" | "high" | "urgent";
export type MessageDirection = "inbound" | "outbound_manual" | "system";
export type MessageChannel = "manual" | "portal" | "email" | "whatsapp";

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          full_name: string | null;
          avatar_url: string | null;
          default_org_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          full_name?: string | null;
          avatar_url?: string | null;
          default_org_id?: string | null;
        };
        Update: {
          full_name?: string | null;
          avatar_url?: string | null;
          default_org_id?: string | null;
        };
        Relationships: [];
      };
      organizations: {
        Row: {
          id: string;
          name: string;
          slug: string;
          plan_tier: "free" | "starter" | "agency" | "enterprise";
          settings: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          slug: string;
          plan_tier?: "free" | "starter" | "agency" | "enterprise";
          settings?: Json;
        };
        Update: {
          name?: string;
          slug?: string;
          plan_tier?: "free" | "starter" | "agency" | "enterprise";
          settings?: Json;
        };
        Relationships: [];
      };
      organization_members: {
        Row: {
          id: string;
          organization_id: string;
          user_id: string;
          role: OrgRole;
          joined_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          user_id: string;
          role: OrgRole;
        };
        Update: {
          role?: OrgRole;
        };
        Relationships: [];
      };
      clients: {
        Row: {
          id: string;
          organization_id: string;
          name: string;
          company: string | null;
          email: string | null;
          phone_e164: string | null;
          preferred_channel: MessageChannel;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          name: string;
          company?: string | null;
          email?: string | null;
          phone_e164?: string | null;
          preferred_channel?: MessageChannel;
          notes?: string | null;
        };
        Update: {
          name?: string;
          company?: string | null;
          email?: string | null;
          phone_e164?: string | null;
          preferred_channel?: MessageChannel;
          notes?: string | null;
        };
        Relationships: [];
      };
      requests: {
        Row: {
          id: string;
          organization_id: string;
          client_id: string | null;
          source_id: string | null;
          form_id: string | null;
          title: string;
          status: RequestStatus;
          priority: RequestPriority;
          detected_language: "en" | "hinglish";
          latest_analysis_id: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          client_id?: string | null;
          source_id?: string | null;
          form_id?: string | null;
          title: string;
          status?: RequestStatus;
          priority?: RequestPriority;
          detected_language?: "en" | "hinglish";
          latest_analysis_id?: string | null;
          created_by?: string | null;
        };
        Update: {
          client_id?: string | null;
          title?: string;
          status?: RequestStatus;
          priority?: RequestPriority;
          detected_language?: "en" | "hinglish";
          latest_analysis_id?: string | null;
        };
        Relationships: [];
      };
      messages: {
        Row: {
          id: string;
          organization_id: string;
          request_id: string;
          direction: MessageDirection;
          channel: MessageChannel;
          external_message_id: string | null;
          body_immutable: string;
          body_hash_sha256: string;
          language_hint: string | null;
          attachments_meta: Json;
          received_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          request_id: string;
          direction: MessageDirection;
          channel: MessageChannel;
          external_message_id?: string | null;
          body_immutable: string;
          body_hash_sha256: string;
          language_hint?: string | null;
          attachments_meta?: Json;
          received_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      request_assignments: {
        Row: {
          id: string;
          organization_id: string;
          request_id: string;
          assignee_user_id: string;
          assigned_by: string | null;
          is_primary: boolean;
          assigned_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          request_id: string;
          assignee_user_id: string;
          assigned_by?: string | null;
          is_primary?: boolean;
        };
        Update: {
          is_primary?: boolean;
        };
        Relationships: [];
      };
      activity_logs: {
        Row: {
          id: string;
          organization_id: string;
          actor_user_id: string | null;
          entity_type: string;
          entity_id: string;
          action: string;
          diff_payload: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          actor_user_id?: string | null;
          entity_type: string;
          entity_id: string;
          action: string;
          diff_payload?: Json;
        };
        Update: never;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      is_org_member: {
        Args: { p_org_id: string };
        Returns: boolean;
      };
      has_org_role: {
        Args: { p_org_id: string; p_roles: string[] };
        Returns: boolean;
      };
      create_organization_with_owner: {
        Args: { p_name: string; p_slug: string };
        Returns: string;
      };
    };
  };
}
