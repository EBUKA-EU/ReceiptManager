export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type AppRole = 'user' | 'admin' | 'owner';

/** Possible AI validation states for a receipt (issue #87). */
export type ReceiptValidationStatus = 'pending' | 'valid' | 'invalid';

/**
 * AI-extracted fields stored in the ai_extracted_data JSONB column.
 * All fields are optional — extraction may be partial depending on file quality.
 */
export interface ReceiptAiExtractedData {
  merchant_name?: string;
  amount?: number;
  currency?: string;
  date?: string;
  [key: string]: Json | undefined;
}

export type AppPermission =
  | 'admin.dashboard.read'
  | 'profiles.read.non_admin'
  | 'profiles.update.non_admin'
  | 'receipts.read.all'
  | 'receipts.update.all'
  | 'receipts.delete.all'
  | 'users.role.assign.admin'
  | 'users.role.revoke.admin';

export type PlanType = 'free' | 'pro' | 'enterprise';

export type SubscriptionStatus = 'active' | 'trialing' | 'past_due' | 'canceled' | 'incomplete';

export type BillingState = PlanType | 'cancelled';

export interface Database {
  public: {
    Tables: {
      receipt_checks: {
        Row: {
          id: string;
          user_id: string;
          receipt_id: string | null;
          kind: 'upload' | 'replacement';
          outcome: 'valid' | 'invalid' | 'unavailable' | 'error';
          reason: string | null;
          extracted_data: ReceiptAiExtractedData;
          file_type: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          receipt_id?: string | null;
          kind: 'upload' | 'replacement';
          outcome: 'valid' | 'invalid' | 'unavailable' | 'error';
          reason?: string | null;
          extracted_data?: ReceiptAiExtractedData;
          file_type?: string | null;
          created_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      receipt_uploads: {
        Row: {
          receipt_id: string;
          user_id: string;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      audit_logs: {
        Row: {
          id: string;
          // Null once the acting account has been deleted (the log entry is kept).
          actor_user_id: string | null;
          actor_role: string;
          actor_name: string;
          action: string;
          target_type: string;
          target_id: string;
          target_name: string;
          reason: string;
          metadata: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          actor_user_id: string;
          actor_role: string;
          actor_name: string;
          action: string;
          target_type: string;
          target_id: string;
          target_name: string;
          reason: string;
          metadata?: Json;
          created_at?: string;
        };
        Update: {
          actor_user_id?: string | null;
          actor_role?: string;
          actor_name?: string;
          action?: string;
          target_type?: string;
          target_id?: string;
          target_name?: string;
          reason?: string;
          metadata?: Json;
        };
        Relationships: [];
      };
      contact_messages: {
        Row: {
          id: string;
          name: string;
          email: string;
          message: string;
          status: 'new' | 'resolved';
          source_ip: string | null;
          user_agent: string | null;
          user_id: string | null;
          read_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          email: string;
          message: string;
          status?: 'new' | 'resolved';
          source_ip?: string | null;
          user_agent?: string | null;
          user_id?: string | null;
          read_at?: string | null;
          created_at?: string;
        };
        Update: {
          name?: string;
          email?: string;
          message?: string;
          status?: 'new' | 'resolved';
          source_ip?: string | null;
          user_agent?: string | null;
          user_id?: string | null;
          read_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          id: string;
          full_name: string | null;
          avatar_url: string | null;
          role: AppRole;
          plan_type: PlanType;
          billing_state: BillingState;
          subscription_status: SubscriptionStatus;
          subscription_current_period_start: string | null;
          subscription_current_period_end: string | null;
          subscription_cancel_at_period_end: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          full_name?: string | null;
          avatar_url?: string | null;
          role?: AppRole;
          plan_type?: PlanType;
          billing_state?: BillingState;
          subscription_status?: SubscriptionStatus;
          subscription_current_period_start?: string | null;
          subscription_current_period_end?: string | null;
          subscription_cancel_at_period_end?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          full_name?: string | null;
          avatar_url?: string | null;
          role?: AppRole;
          plan_type?: PlanType;
          billing_state?: BillingState;
          subscription_status?: SubscriptionStatus;
          subscription_current_period_start?: string | null;
          subscription_current_period_end?: string | null;
          subscription_cancel_at_period_end?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      plans: {
        Row: {
          id: string;
          plan_type: PlanType;
          plan_amount: number;
          monthly_receipt_limit: number | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          plan_type: PlanType;
          plan_amount: number;
          monthly_receipt_limit?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          plan_type?: PlanType;
          plan_amount?: number;
          monthly_receipt_limit?: number | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      receipts: {
        Row: {
          id: string;
          user_id: string;
          merchant_name: string;
          amount: number;
          currency: string;
          category: string | null;
          purchased_at: string;
          notes: string | null;
          receipt_image_url: string | null;
          created_at: string;
          updated_at: string;
          deleted_at: string | null;
          deleted_by: string | null;
          delete_reason: string | null;
          // AI validation fields (issue #87)
          validation_status: ReceiptValidationStatus;
          validation_reason: string | null;
          validated_at: string | null;
          ai_extracted_data: ReceiptAiExtractedData;
        };
        Insert: {
          id?: string;
          user_id: string;
          merchant_name: string;
          amount: number;
          currency?: string;
          category?: string | null;
          purchased_at?: string;
          notes?: string | null;
          receipt_image_url?: string | null;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
          deleted_by?: string | null;
          delete_reason?: string | null;
          validation_status?: ReceiptValidationStatus;
          validation_reason?: string | null;
          validated_at?: string | null;
          ai_extracted_data?: ReceiptAiExtractedData;
        };
        Update: {
          merchant_name?: string;
          amount?: number;
          currency?: string;
          category?: string | null;
          purchased_at?: string;
          notes?: string | null;
          receipt_image_url?: string | null;
          updated_at?: string;
          deleted_at?: string | null;
          deleted_by?: string | null;
          delete_reason?: string | null;
          validation_status?: ReceiptValidationStatus;
          validation_reason?: string | null;
          validated_at?: string | null;
          ai_extracted_data?: ReceiptAiExtractedData;
        };
        Relationships: [
          {
            foreignKeyName: 'receipts_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      role_permissions: {
        Row: {
          id: number;
          role: AppRole;
          permission: AppPermission;
        };
        Insert: {
          id?: number;
          role: AppRole;
          permission: AppPermission;
        };
        Update: {
          role?: AppRole;
          permission?: AppPermission;
        };
        Relationships: [];
      };
      subscriptions: {
        Row: {
          id: string;
          user_id: string;
          plan_uuid: string;
          plan_type: PlanType;
          plan_amount: number;
          status: SubscriptionStatus;
          current_period_start: string;
          current_period_end: string | null;
          stripe_subscription_id: string | null;
          stripe_customer_id: string | null;
          cancel_at_period_end: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          plan_uuid: string;
          plan_type?: PlanType;
          plan_amount?: number;
          status: SubscriptionStatus;
          current_period_start?: string;
          current_period_end?: string | null;
          stripe_subscription_id?: string | null;
          stripe_customer_id?: string | null;
          cancel_at_period_end?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          plan_uuid?: string;
          plan_type?: PlanType;
          plan_amount?: number;
          status?: SubscriptionStatus;
          current_period_start?: string;
          current_period_end?: string | null;
          stripe_subscription_id?: string | null;
          stripe_customer_id?: string | null;
          cancel_at_period_end?: boolean;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'subscriptions_plan_uuid_fkey';
            columns: ['plan_uuid'];
            isOneToOne: false;
            referencedRelation: 'plans';
            referencedColumns: ['id'];
          },
        ];
      };
      team_members: {
        Row: {
          id: string;
          user_id: string | null;
          display_name: string;
          title: string;
          bio: string | null;
          avatar_url: string | null;
          display_order: number;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string | null;
          display_name: string;
          title?: string;
          bio?: string | null;
          avatar_url?: string | null;
          display_order?: number;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          display_name?: string;
          title?: string;
          bio?: string | null;
          avatar_url?: string | null;
          display_order?: number;
          is_active?: boolean;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'team_members_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: true;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      user_roles: {
        Row: {
          id: number;
          user_id: string;
          role: AppRole;
        };
        Insert: {
          id?: number;
          user_id: string;
          role: AppRole;
        };
        Update: {
          user_id?: string;
          role?: AppRole;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      authorize: {
        Args: {
          requested_permission: AppPermission;
        };
        Returns: boolean;
      };
      consume_rate_limit: {
        Args: {
          p_key: string;
          p_max: number;
          p_window_ms: number;
        };
        Returns: number;
      };
      refund_rate_limit: {
        Args: {
          p_key: string;
        };
        Returns: undefined;
      };
    };
    Enums: {
      app_role: AppRole;
      app_permission: AppPermission;
    };
    CompositeTypes: Record<string, never>;
  };
}
