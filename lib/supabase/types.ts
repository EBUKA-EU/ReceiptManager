export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          full_name: string | null;
          avatar_url: string | null;
          role: 'user' | 'admin';
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          full_name?: string | null;
          avatar_url?: string | null;
          role?: 'user' | 'admin';
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          full_name?: string | null;
          avatar_url?: string | null;
          role?: 'user' | 'admin';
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
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
