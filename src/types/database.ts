export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      note_templates: {
        Row: {
          id: string;
          user_id: string;
          title: string;
          description: string | null;
          category: string;
          type: string;
          content: string;
          icon_name: string | null;
          created_at: string | null;
          updated_at: string | null;
          last_modified_ms: number | null;
          deleted: number | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          title: string;
          description?: string | null;
          category?: string;
          type?: string;
          content: string;
          icon_name?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
          last_modified_ms?: number | null;
          deleted?: number | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          title?: string;
          description?: string | null;
          category?: string;
          type?: string;
          content?: string;
          icon_name?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
          last_modified_ms?: number | null;
          deleted?: number | null;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          id: string;
          email: string | null;
          user_profile: string | null;
          default_control_level: string | null;
          is_premium: boolean | null;
          onboarding_completed: boolean | null;
          updated_at: string | null;
          created_at?: string | null;
          last_seen_at?: string | null;
          country?: string | null;
          region?: string | null;
          status?: string | null;
          suspended_at?: string | null;
          suspended_reason?: string | null;
          app_platform?: string | null;
          app_version?: string | null;
        };
        Insert: {
          id: string;
          email?: string | null;
          user_profile?: string | null;
          default_control_level?: string | null;
          is_premium?: boolean | null;
          onboarding_completed?: boolean | null;
          updated_at?: string | null;
          created_at?: string | null;
          last_seen_at?: string | null;
          country?: string | null;
          region?: string | null;
          status?: string | null;
          suspended_at?: string | null;
          suspended_reason?: string | null;
          app_platform?: string | null;
          app_version?: string | null;
        };
        Update: {
          id?: string;
          email?: string | null;
          user_profile?: string | null;
          default_control_level?: string | null;
          is_premium?: boolean | null;
          onboarding_completed?: boolean | null;
          updated_at?: string | null;
          created_at?: string | null;
          last_seen_at?: string | null;
          country?: string | null;
          region?: string | null;
          status?: string | null;
          suspended_at?: string | null;
          suspended_reason?: string | null;
          app_platform?: string | null;
          app_version?: string | null;
        };
        Relationships: [];
      };
      reminders: {
        Row: {
          id: string;
          user_id: string;
          title: string;
          description: string | null;
          due_date_ms: number;
          snooze_until_ms: number | null;
          repeat_rule: string | null;
          control_level: string | null;
          priority: number | null;
          status: string | null;
          next_attempt_ms: number | null;
          retry_count: number | null;
          max_retries: number | null;
          last_modified_ms: number;
          deleted: number | null;
          deleted_at_ms: number | null;
          notification_ids: string | null;
          attachments: string | null;
          links: string | null;
          subtasks: string | null;
          event_id: string | null;
          offset_minutes: number | null;
          escalation_enabled: boolean;
          escalation_delay_minutes: number;
        };
        Insert: {
          id?: string;
          user_id: string;
          title: string;
          description?: string | null;
          due_date_ms: number;
          snooze_until_ms?: number | null;
          repeat_rule?: string | null;
          control_level?: string | null;
          priority?: number | null;
          status?: string | null;
          next_attempt_ms?: number | null;
          retry_count?: number | null;
          max_retries?: number | null;
          last_modified_ms?: number;
          deleted?: number | null;
          deleted_at_ms?: number | null;
          notification_ids?: string | null;
          attachments?: string | null;
          links?: string | null;
          subtasks?: string | null;
          event_id?: string | null;
          offset_minutes?: number | null;
          escalation_enabled?: boolean;
          escalation_delay_minutes?: number;
        };
        Update: {
          id?: string;
          user_id?: string;
          title?: string;
          description?: string | null;
          due_date_ms?: number;
          snooze_until_ms?: number | null;
          repeat_rule?: string | null;
          control_level?: string | null;
          priority?: number | null;
          status?: string | null;
          next_attempt_ms?: number | null;
          retry_count?: number | null;
          max_retries?: number | null;
          last_modified_ms?: number;
          deleted?: number | null;
          deleted_at_ms?: number | null;
          notification_ids?: string | null;
          attachments?: string | null;
          links?: string | null;
          subtasks?: string | null;
          event_id?: string | null;
          offset_minutes?: number | null;
          escalation_enabled?: boolean;
          escalation_delay_minutes?: number;
        };
        Relationships: [];
      };
      events: {
        Row: {
          id: string;
          user_id: string;
          title: string;
          description: string | null;
          start_time_ms: number;
          end_time_ms: number;
          repeat_rule: string | null;
          recurrence_rule?: string | null;
          recurrence_parent_id?: string | null;
          location: string | null;
          color: string | null;
          note_id: string | null;
          folder_id?: string | null;
          deleted: number | null;
          tags: Json | null;
          is_all_day: boolean | null;
          all_day_date: string | null;
          timezone: string | null;
          is_birthday_like?: boolean | null;
          notification_offset_min?: number | null;
          notification_offsets?: string | null;
          notification_ids?: string | null;
          category_id?: string | null;
          attachments?: string | null;
          created_at_ms: number;
          updated_at_ms: number;
          last_modified_ms: number;
        };
        Insert: {
          id?: string;
          user_id: string;
          title: string;
          description?: string | null;
          start_time_ms: number;
          end_time_ms: number;
          repeat_rule?: string | null;
          recurrence_rule?: string | null;
          recurrence_parent_id?: string | null;
          location?: string | null;
          color?: string | null;
          note_id?: string | null;
          folder_id?: string | null;
          deleted?: number | null;
          tags?: Json | null;
          is_all_day?: boolean | null;
          all_day_date?: string | null;
          timezone?: string | null;
          is_birthday_like?: boolean | null;
          notification_offset_min?: number | null;
          notification_offsets?: string | null;
          notification_ids?: string | null;
          category_id?: string | null;
          attachments?: string | null;
          created_at_ms?: number;
          updated_at_ms?: number;
          last_modified_ms?: number;
        };
        Update: {
          id?: string;
          user_id?: string;
          title?: string;
          description?: string | null;
          start_time_ms?: number;
          end_time_ms?: number;
          repeat_rule?: string | null;
          recurrence_rule?: string | null;
          recurrence_parent_id?: string | null;
          location?: string | null;
          color?: string | null;
          note_id?: string | null;
          folder_id?: string | null;
          deleted?: number | null;
          tags?: Json | null;
          is_all_day?: boolean | null;
          all_day_date?: string | null;
          timezone?: string | null;
          is_birthday_like?: boolean | null;
          notification_offset_min?: number | null;
          notification_offsets?: string | null;
          notification_ids?: string | null;
          category_id?: string | null;
          attachments?: string | null;
          created_at_ms?: number;
          updated_at_ms?: number;
          last_modified_ms?: number;
        };
        Relationships: [];
      };
      folders: {
        Row: {
          id: string;
          user_id: string;
          parent_id: string | null;
          name: string;
          icon: string | null;
          color: string | null;
          is_pinned: number | null;
          created_at_ms: number;
          updated_at_ms: number;
          last_modified_ms: number;
          deleted: number | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          parent_id?: string | null;
          name: string;
          icon?: string | null;
          color?: string | null;
          is_pinned?: number | null;
          created_at_ms?: number;
          updated_at_ms?: number;
          last_modified_ms?: number;
          deleted?: number | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          parent_id?: string | null;
          name?: string;
          icon?: string | null;
          color?: string | null;
          is_pinned?: number | null;
          created_at_ms?: number;
          updated_at_ms?: number;
          last_modified_ms?: number;
          deleted?: number | null;
        };
        Relationships: [];
      };
      notes: {
        Row: {
          id: string;
          user_id: string;
          folder_id: string | null;
          event_id: string | null;
          title: string | null;
          content: string | null;
          created_at_ms: number;
          updated_at_ms: number;
          is_pinned: number | null;
          attachments: string | null;
          links: string | null;
          deleted: number | null;
          last_modified_ms: number;
          created_at: string | null;
          sync_mode: 'rest' | 'yjs';
          preview_text: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          folder_id?: string | null;
          event_id?: string | null;
          title?: string | null;
          content?: string | null;
          created_at_ms?: number;
          updated_at_ms?: number;
          is_pinned?: number | null;
          attachments?: string | null;
          links?: string | null;
          deleted?: number | null;
          last_modified_ms?: number;
          created_at?: string | null;
          sync_mode?: 'rest' | 'yjs';
          preview_text?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          folder_id?: string | null;
          event_id?: string | null;
          title?: string | null;
          content?: string | null;
          created_at_ms?: number;
          updated_at_ms?: number;
          is_pinned?: number | null;
          attachments?: string | null;
          links?: string | null;
          deleted?: number | null;
          last_modified_ms?: number;
          created_at?: string | null;
          sync_mode?: 'rest' | 'yjs';
          preview_text?: string | null;
        };
        Relationships: [];
      };
      note_yjs_updates: {
        Row: {
          id: number;
          note_id: string;
          client_id: string;
          user_id: string | null;
          update_data: string;
          update_hash: string;
          created_at: string;
        };
        Insert: {
          note_id: string;
          client_id: string;
          user_id?: string | null;
          update_data: string;
          update_hash: string;
        };
        Update: {
          note_id?: string;
          client_id?: string;
          user_id?: string | null;
          update_data?: string;
          update_hash?: string;
        };
        Relationships: [];
      };
      note_yjs_snapshots: {
        Row: {
          note_id: string;
          snapshot: string;
          state_vector: string;
          server_clock: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          note_id: string;
          snapshot: string;
          state_vector: string;
          server_clock?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          note_id?: string;
          snapshot?: string;
          state_vector?: string;
          server_clock?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      share_invitations: {
        Row: {
          id: string;
          invite_code: string;
          owner_id: string;
          target_type: string;
          target_id: string;
          target_name: string | null;
          role: string;
          is_public_members: boolean | null;
          batch_items: Json | null;
          status: string;
          created_at: string | null;
          expires_at: string | null;
          max_uses: number | null;
          uses_count: number;
          share_mode: string;
        };
        Insert: {
          id?: string;
          invite_code?: string;
          owner_id: string;
          target_type: string;
          target_id: string;
          target_name?: string | null;
          role?: string;
          is_public_members?: boolean | null;
          batch_items?: Json | null;
          status?: string;
          created_at?: string | null;
          expires_at?: string | null;
          max_uses?: number | null;
          uses_count?: number;
          share_mode?: string;
        };
        Update: {
          id?: string;
          invite_code?: string;
          owner_id?: string;
          target_type?: string;
          target_id?: string;
          target_name?: string | null;
          role?: string;
          is_public_members?: boolean | null;
          batch_items?: Json | null;
          status?: string;
          created_at?: string | null;
          expires_at?: string | null;
          max_uses?: number | null;
          uses_count?: number;
          share_mode?: string;
        };
        Relationships: [];
      };
      push_tokens: {
        Row: {
          id: string;
          user_id: string;
          token: string;
          platform: string;
          device_id: string | null;
          device_model: string | null;
          location: string | null;
          created_at: string | null;
          updated_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          token: string;
          platform: string;
          device_id?: string | null;
          device_model?: string | null;
          location?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          token?: string;
          platform?: string;
          device_id?: string | null;
          device_model?: string | null;
          location?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Relationships: [];
      };
      web_push_subscriptions: {
        Row: {
          id: string;
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth: string;
          user_agent: string | null;
          is_pwa: boolean | null;
          location: string | null;
          created_at: string;
          last_seen_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth: string;
          user_agent?: string | null;
          is_pwa?: boolean | null;
          location?: string | null;
          created_at?: string;
          last_seen_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          endpoint?: string;
          p256dh?: string;
          auth?: string;
          user_agent?: string | null;
          is_pwa?: boolean | null;
          location?: string | null;
          created_at?: string;
          last_seen_at?: string;
        };
        Relationships: [];
      };
      notification_deliveries: {
        Row: {
          id: string;
          reminder_id: string;
          user_id: string;
          attempt_type: string;
          delivered_at: string;
        };
        Insert: {
          id?: string;
          reminder_id: string;
          user_id: string;
          attempt_type: string;
          delivered_at?: string;
        };
        Update: {
          id?: string;
          reminder_id?: string;
          user_id?: string;
          attempt_type?: string;
          delivered_at?: string;
        };
        Relationships: [];
      };
      event_notification_deliveries: {
        Row: {
          id: string;
          event_id: string;
          user_id: string;
          attempt_key: string;
          delivered_at: string;
        };
        Insert: {
          id?: string;
          event_id: string;
          user_id: string;
          attempt_key: string;
          delivered_at?: string;
        };
        Update: {
          id?: string;
          event_id?: string;
          user_id?: string;
          attempt_key?: string;
          delivered_at?: string;
        };
        Relationships: [];
      };
      collaborations: {
        Row: {
          id: string;
          target_type: string;
          target_id: string;
          owner_id: string;
          member_id: string;
          role: string;
          is_public_members: boolean | null;
          joined_at: string | null;
        };
        Insert: {
          id?: string;
          target_type: string;
          target_id: string;
          owner_id: string;
          member_id: string;
          role?: string;
          is_public_members?: boolean | null;
          joined_at?: string | null;
        };
        Update: {
          id?: string;
          target_type?: string;
          target_id?: string;
          owner_id?: string;
          member_id?: string;
          role?: string;
          is_public_members?: boolean | null;
          joined_at?: string | null;
        };
        Relationships: [];
      };
      collaboration_activity: {
        Row: {
          id: string;
          target_type: string;
          target_id: string;
          actor_id: string;
          actor_name: string | null;
          action: string;
          item_title: string | null;
          details: string | null;
          created_at: string | null;
        };
        Insert: {
          id?: string;
          target_type: string;
          target_id: string;
          actor_id: string;
          actor_name?: string | null;
          action: string;
          item_title?: string | null;
          details?: string | null;
          created_at?: string | null;
        };
        Update: {
          id?: string;
          target_type?: string;
          target_id?: string;
          actor_id?: string;
          actor_name?: string | null;
          action?: string;
          item_title?: string | null;
          details?: string | null;
          created_at?: string | null;
        };
        Relationships: [];
      };
      compliance_events: {
        Row: {
          id: string;
          user_id: string | null;
          reminder_id: string;
          event_type: string;
          timestamp_ms: number;
          synced: number | null;
        };
        Insert: {
          id?: string;
          user_id?: string | null;
          reminder_id: string;
          event_type: string;
          timestamp_ms: number;
          synced?: number | null;
        };
        Update: {
          id?: string;
          user_id?: string | null;
          reminder_id?: string;
          event_type?: string;
          timestamp_ms?: number;
          synced?: number | null;
        };
        Relationships: [];
      };
      tags: {
        Row: {
          id: string;
          user_id: string | null;
          name: string;
          slug: string;
          color: string | null;
          created_at: number;
          updated_at: number;
        };
        Insert: {
          id: string;
          user_id?: string | null;
          name: string;
          slug: string;
          color?: string | null;
          created_at: number;
          updated_at: number;
        };
        Update: {
          id?: string;
          user_id?: string | null;
          name?: string;
          slug?: string;
          color?: string | null;
          created_at?: number;
          updated_at?: number;
        };
        Relationships: [];
      };
      item_tags: {
        Row: {
          user_id: string | null;
          item_type: string;
          item_id: string;
          tag_id: string;
        };
        Insert: {
          user_id?: string | null;
          item_type: string;
          item_id: string;
          tag_id: string;
        };
        Update: {
          user_id?: string | null;
          item_type?: string;
          item_id?: string;
          tag_id?: string;
        };
        Relationships: [];
      };
      assistant_threads: {
        Row: {
          id: string;
          user_id: string;
          title: string;
          created_at_ms: number;
          updated_at_ms: number;
          last_modified_ms: number;
          deleted: number;
        };
        Insert: {
          id?: string;
          user_id: string;
          title?: string;
          created_at_ms: number;
          updated_at_ms: number;
          last_modified_ms: number;
          deleted?: number;
        };
        Update: {
          id?: string;
          user_id?: string;
          title?: string;
          created_at_ms?: number;
          updated_at_ms?: number;
          last_modified_ms?: number;
          deleted?: number;
        };
        Relationships: [];
      };
      assistant_messages: {
        Row: {
          id: string;
          thread_id: string;
          user_id: string;
          role: 'user' | 'assistant';
          content: string;
          references_json: Json;
          proposal_json: Json | null;
          proposal_status: 'pending' | 'confirmed' | 'discarded' | null;
          attachment_meta: Json | null;
          input_tokens: number | null;
          output_tokens: number | null;
          created_at_ms: number;
          last_modified_ms: number;
          deleted: number;
        };
        Insert: {
          id?: string;
          thread_id: string;
          user_id: string;
          role: 'user' | 'assistant';
          content: string;
          references_json?: Json;
          proposal_json?: Json | null;
          proposal_status?: 'pending' | 'confirmed' | 'discarded' | null;
          attachment_meta?: Json | null;
          input_tokens?: number | null;
          output_tokens?: number | null;
          created_at_ms: number;
          last_modified_ms: number;
          deleted?: number;
        };
        Update: {
          id?: string;
          thread_id?: string;
          user_id?: string;
          role?: 'user' | 'assistant';
          content?: string;
          references_json?: Json;
          proposal_json?: Json | null;
          proposal_status?: 'pending' | 'confirmed' | 'discarded' | null;
          attachment_meta?: Json | null;
          input_tokens?: number | null;
          output_tokens?: number | null;
          created_at_ms?: number;
          last_modified_ms?: number;
          deleted?: number;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      append_note_yjs_update: {
        Args: {
          p_note_id: string;
          p_client_id: string;
          p_update_data: string;
          p_update_hash: string;
        };
        Returns: Json;
      };
      activate_note_yjs_mode: {
        Args: {
          p_note_id: string;
          p_client_id: string;
          p_initial_update_data: string;
          p_initial_update_hash: string;
          p_expected_content_hash: string;
          p_expected_updated_at_ms: number;
          p_initial_state_vector?: string | null;
        };
        Returns: Json;
      };
      compact_note_yjs_snapshot: {
        Args: {
          p_note_id: string;
          p_snapshot_data: string;
          p_state_vector: string;
          p_up_to_update_id: number;
          p_snapshot_hash: string;
        };
        Returns: Json;
      };
      accept_share_invitation: {
        Args: {
          p_invite_code: string;
        };
        Returns: Json;
      };
      delete_user_account: {
        Args: Record<string, never>;
        Returns: undefined;
      };
      delete_assistant_history: {
        Args: Record<string, never>;
        Returns: undefined;
      };
      update_collaboration_role: {
        Args: {
          p_collaboration_id: string;
          p_role: string;
        };
        Returns: Json;
      };
      update_collaboration_role_by_member: {
        Args: {
          p_target_type: string;
          p_target_id: string;
          p_member_id: string;
          p_role: string;
        };
        Returns: Json;
      };
      set_guest_permission: {
        Args: {
          p_target_type: string;
          p_target_id: string;
          p_role: string;
        };
        Returns: Json;
      };
      rpc_get_my_google_integration: {
        Args: Record<string, never>;
        Returns: {
          id: string;
          provider: string;
          google_sub: string;
          google_email: string | null;
          oauth_client_kind: string;
          scopes: string[];
          status: string;
          disconnect_requested: boolean;
          connected_at: string;
          last_refreshed_at: string | null;
          last_error_code: string | null;
          updated_at: string;
        }[];
      };
      upsert_web_push_subscription: {
        Args: {
          p_endpoint: string;
          p_p256dh: string;
          p_auth: string;
          p_user_agent?: string | null;
        };
        Returns: undefined;
      };
      log_usage_event: {
        Args: {
          p_feature: string;
          p_action: string;
          p_platform?: string;
          p_app_version?: string | null;
          p_tokens?: number | null;
          p_country?: string | null;
          p_region?: string | null;
        };
        Returns: Json;
      };
      my_staff_identity: {
        Args: Record<string, never>;
        Returns: Json;
      };
      admin_get_overview: {
        Args: { p_days?: number };
        Returns: Json;
      };
      admin_list_users: {
        Args: {
          p_search?: string | null;
          p_tier?: string | null;
          p_status?: string | null;
          p_sub_status?: string | null;
          p_country?: string | null;
          p_active_within_days?: number | null;
          p_sort_by?: string;
          p_sort_dir?: string;
          p_limit?: number;
          p_offset?: number;
        };
        Returns: Json;
      };
      admin_get_user_detail: {
        Args: { p_user_id: string };
        Returns: Json;
      };
      admin_get_analytics: {
        Args: { p_days?: number };
        Returns: Json;
      };
      admin_get_geography: {
        Args: Record<string, never>;
        Returns: Json;
      };
      admin_get_infrastructure: {
        Args: Record<string, never>;
        Returns: Json;
      };
      admin_list_audit_logs: {
        Args: {
          p_action?: string | null;
          p_limit?: number;
          p_offset?: number;
        };
        Returns: Json;
      };
      admin_list_staff: {
        Args: Record<string, never>;
        Returns: Json;
      };
      admin_upsert_staff_member: {
        Args: {
          p_email: string;
          p_role: string;
          p_active?: boolean;
          p_notes?: string | null;
        };
        Returns: Json;
      };
      admin_set_role_permissions: {
        Args: {
          p_role: string;
          p_permissions: string[];
        };
        Returns: Json;
      };
      admin_update_settings: {
        Args: {
          p_key: string;
          p_value: Json;
        };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
}
