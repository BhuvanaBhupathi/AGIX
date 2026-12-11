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
      activities: {
        Row: {
          actor_name: string
          created_at: string
          description: string | null
          id: string
          owner_id: string | null
          project_id: string | null
          project_name: string | null
          title: string
          type: string
        }
        ComputedFields: never
        Insert: {
          actor_name?: string
          created_at?: string
          description?: string | null
          id?: string
          owner_id?: string | null
          project_id?: string | null
          project_name?: string | null
          title: string
          type: string
        }
        Update: {
          actor_name?: string
          created_at?: string
          description?: string | null
          id?: string
          owner_id?: string | null
          project_id?: string | null
          project_name?: string | null
          title?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "activities_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      approvals: {
        Row: {
          client_email: string | null
          client_name: string
          created_at: string
          direction_id: string
          feedback: string | null
          id: string
          signature: string | null
          status: string
          version_id: string
        }
        ComputedFields: never
        Insert: {
          client_email?: string | null
          client_name: string
          created_at?: string
          direction_id: string
          feedback?: string | null
          id?: string
          signature?: string | null
          status?: string
          version_id: string
        }
        Update: {
          client_email?: string | null
          client_name?: string
          created_at?: string
          direction_id?: string
          feedback?: string | null
          id?: string
          signature?: string | null
          status?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "approvals_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "direction_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      client_reviews: {
        Row: {
          approved_at: string | null
          client_token: string
          created_at: string
          direction_id: string
          feedback: string | null
          id: string
          status: string
          version_id: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          client_token: string
          created_at?: string
          direction_id: string
          feedback?: string | null
          id?: string
          status?: string
          version_id: string
        }
        Update: {
          approved_at?: string | null
          client_token?: string
          created_at?: string
          direction_id?: string
          feedback?: string | null
          id?: string
          status?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_reviews_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "direction_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          company: string | null
          contact: string | null
          created_at: string
          email: string | null
          id: string
          name: string
          notes: string | null
          owner_id: string | null
          phone: string | null
          projects_count: number
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company?: string | null
          contact?: string | null
          created_at?: string
          email?: string | null
          id?: string
          name: string
          notes?: string | null
          owner_id?: string | null
          phone?: string | null
          projects_count?: number
          status?: string
          updated_at?: string
        }
        Update: {
          company?: string | null
          contact?: string | null
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          notes?: string | null
          owner_id?: string | null
          phone?: string | null
          projects_count?: number
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      comments: {
        Row: {
          author: string
          author_type: string
          content: string
          created_at: string
          direction_id: string
          id: string
          position_x: number | null
          position_y: number | null
          resolved: boolean
          version_id: string
        }
        ComputedFields: never
        Insert: {
          author: string
          author_type?: string
          content: string
          created_at?: string
          direction_id: string
          id?: string
          position_x?: number | null
          position_y?: number | null
          resolved?: boolean
          version_id: string
        }
        Update: {
          author?: string
          author_type?: string
          content?: string
          created_at?: string
          direction_id?: string
          id?: string
          position_x?: number | null
          position_y?: number | null
          resolved?: boolean
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comments_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "direction_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      direction_versions: {
        Row: {
          author: string
          canvas_items: NonNullable<Json>
          description: string | null
          direction_id: string
          id: string
          name: string
          notes: string | null
          project_id: string
          published_at: string
          version_number: number
        }
        ComputedFields: never
        Insert: {
          author?: string
          canvas_items?: NonNullable<Json>
          description?: string | null
          direction_id: string
          id?: string
          name: string
          notes?: string | null
          project_id: string
          published_at?: string
          version_number?: number
        }
        Update: {
          author?: string
          canvas_items?: NonNullable<Json>
          description?: string | null
          direction_id?: string
          id?: string
          name?: string
          notes?: string | null
          project_id?: string
          published_at?: string
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "direction_versions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      library_items: {
        Row: {
          data: NonNullable<Json>
          id: string
          name: string
          owner_id: string | null
          saved_at: string
          source: string | null
          tags: NonNullable<Json>
          type: string
        }
        ComputedFields: never
        Insert: {
          data?: NonNullable<Json>
          id?: string
          name: string
          owner_id?: string | null
          saved_at?: string
          source?: string | null
          tags?: NonNullable<Json>
          type: string
        }
        Update: {
          data?: NonNullable<Json>
          id?: string
          name?: string
          owner_id?: string | null
          saved_at?: string
          source?: string | null
          tags?: NonNullable<Json>
          type?: string
        }
        Relationships: []
      }
      projects: {
        Row: {
          brand_brain: Json | null
          canvas_objects: NonNullable<Json>
          client_id: string | null
          client_name: string
          created_at: string
          id: string
          materials: NonNullable<Json>
          name: string
          notes: string | null
          owner_id: string | null
          progress: number
          status: string
          type: string
          updated_at: string
          visual_preview: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          brand_brain?: Json | null
          canvas_objects?: NonNullable<Json>
          client_id?: string | null
          client_name: string
          created_at?: string
          id: string
          materials?: NonNullable<Json>
          name: string
          notes?: string | null
          owner_id?: string | null
          progress?: number
          status?: string
          type?: string
          updated_at?: string
          visual_preview?: NonNullable<Json>
        }
        Update: {
          brand_brain?: Json | null
          canvas_objects?: NonNullable<Json>
          client_id?: string | null
          client_name?: string
          created_at?: string
          id?: string
          materials?: NonNullable<Json>
          name?: string
          notes?: string | null
          owner_id?: string | null
          progress?: number
          status?: string
          type?: string
          updated_at?: string
          visual_preview?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "projects_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      review_shares: {
        Row: {
          access_level: string
          active: boolean
          created_at: string
          direction_id: string
          expires_at: string | null
          id: string
          project_id: string
          token: string
        }
        ComputedFields: never
        Insert: {
          access_level?: string
          active?: boolean
          created_at?: string
          direction_id: string
          expires_at?: string | null
          id?: string
          project_id: string
          token: string
        }
        Update: {
          access_level?: string
          active?: boolean
          created_at?: string
          direction_id?: string
          expires_at?: string | null
          id?: string
          project_id?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "review_shares_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      users: {
        Row: {
          auth_user_id: string | null
          avatar: string | null
          created_at: string
          email: string
          full_name: string | null
          id: string
          name: string
          role: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_user_id?: string | null
          avatar?: string | null
          created_at?: string
          email: string
          full_name?: string | null
          id: string
          name: string
          role?: string
          updated_at?: string
        }
        Update: {
          auth_user_id?: string | null
          avatar?: string | null
          created_at?: string
          email?: string
          full_name?: string | null
          id?: string
          name?: string
          role?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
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
