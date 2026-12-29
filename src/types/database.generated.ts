export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      activity_log: {
        Row: {
          action: string
          created_at: string | null
          details: Json | null
          id: number
          movie_id: number | null
          user_id: string
        }
        Insert: {
          action: string
          created_at?: string | null
          details?: Json | null
          id?: number
          movie_id?: number | null
          user_id: string
        }
        Update: {
          action?: string
          created_at?: string | null
          details?: Json | null
          id?: number
          movie_id?: number | null
          user_id?: string
        }
        Relationships: []
      }
      cineclub_config: {
        Row: {
          created_at: string | null
          id: number
          invite_code: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          id?: number
          invite_code: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: number
          invite_code?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      cineclub_film_ratings: {
        Row: {
          club_id: string
          id: string
          poster_path: string | null
          rated_at: string | null
          rating: number | null
          review: string | null
          title: string
          tmdb_id: number
          user_id: string
        }
        Insert: {
          club_id: string
          id?: string
          poster_path?: string | null
          rated_at?: string | null
          rating?: number | null
          review?: string | null
          title: string
          tmdb_id: number
          user_id: string
        }
        Update: {
          club_id?: string
          id?: string
          poster_path?: string | null
          rated_at?: string | null
          rating?: number | null
          review?: string | null
          title?: string
          tmdb_id?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cineclub_film_ratings_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "cineclubs"
            referencedColumns: ["id"]
          },
        ]
      }
      cineclub_members: {
        Row: {
          club_id: string
          joined_at: string
          role: string
          user_id: string
        }
        Insert: {
          club_id: string
          joined_at?: string
          role?: string
          user_id: string
        }
        Update: {
          club_id?: string
          joined_at?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cineclub_members_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "cineclubs"
            referencedColumns: ["id"]
          },
        ]
      }
      cineclub_proposals: {
        Row: {
          club_id: string
          id: string
          poster_path: string | null
          proposed_at: string | null
          proposed_by: string | null
          title: string
          tmdb_id: number
        }
        Insert: {
          club_id: string
          id?: string
          poster_path?: string | null
          proposed_at?: string | null
          proposed_by?: string | null
          title: string
          tmdb_id: number
        }
        Update: {
          club_id?: string
          id?: string
          poster_path?: string | null
          proposed_at?: string | null
          proposed_by?: string | null
          title?: string
          tmdb_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "cineclub_proposals_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "cineclubs"
            referencedColumns: ["id"]
          },
        ]
      }
      cineclub_screening_participants: {
        Row: {
          attendance_confirmed_at: string | null
          invited_at: string
          responded_at: string | null
          response: string
          screening_id: string
          user_id: string
        }
        Insert: {
          attendance_confirmed_at?: string | null
          invited_at?: string
          responded_at?: string | null
          response?: string
          screening_id: string
          user_id: string
        }
        Update: {
          attendance_confirmed_at?: string | null
          invited_at?: string
          responded_at?: string | null
          response?: string
          screening_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cineclub_screening_participants_screening_id_fkey"
            columns: ["screening_id"]
            isOneToOne: false
            referencedRelation: "cineclub_screenings"
            referencedColumns: ["id"]
          },
        ]
      }
      cineclub_screenings: {
        Row: {
          club_id: string
          completed_at: string | null
          created_at: string
          created_by: string
          id: string
          invite_all: boolean
          location: string | null
          poster_path: string | null
          revision: number
          starts_at: string
          status: string
          time_zone: string
          title: string
          tmdb_id: number
          updated_at: string
        }
        Insert: {
          club_id: string
          completed_at?: string | null
          created_at?: string
          created_by: string
          id?: string
          invite_all?: boolean
          location?: string | null
          poster_path?: string | null
          revision?: number
          starts_at: string
          status?: string
          time_zone: string
          title: string
          tmdb_id: number
          updated_at?: string
        }
        Update: {
          club_id?: string
          completed_at?: string | null
          created_at?: string
          created_by?: string
          id?: string
          invite_all?: boolean
          location?: string | null
          poster_path?: string | null
          revision?: number
          starts_at?: string
          status?: string
          time_zone?: string
          title?: string
          tmdb_id?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cineclub_screenings_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "cineclubs"
            referencedColumns: ["id"]
          },
        ]
      }
      cineclub_votes: {
        Row: {
          club_id: string
          id: string
          proposal_id: string
          user_id: string
          vote_type: string
          voted_at: string | null
        }
        Insert: {
          club_id: string
          id?: string
          proposal_id: string
          user_id: string
          vote_type: string
          voted_at?: string | null
        }
        Update: {
          club_id?: string
          id?: string
          proposal_id?: string
          user_id?: string
          vote_type?: string
          voted_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cineclub_votes_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "cineclubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cineclub_votes_club_proposal_fkey"
            columns: ["club_id", "proposal_id"]
            isOneToOne: false
            referencedRelation: "cineclub_proposals"
            referencedColumns: ["club_id", "id"]
          },
        ]
      }
      cineclub_watched_films: {
        Row: {
          added_by: string | null
          club_id: string
          created_at: string
          id: string
          poster_path: string | null
          title: string
          tmdb_id: number
          watch_date: string
        }
        Insert: {
          added_by?: string | null
          club_id: string
          created_at?: string
          id?: string
          poster_path?: string | null
          title: string
          tmdb_id: number
          watch_date?: string
        }
        Update: {
          added_by?: string | null
          club_id?: string
          created_at?: string
          id?: string
          poster_path?: string | null
          title?: string
          tmdb_id?: number
          watch_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "cineclub_watched_films_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "cineclubs"
            referencedColumns: ["id"]
          },
        ]
      }
      cineclubs: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          invite_code: string
          name: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          invite_code?: string
          name: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          invite_code?: string
          name?: string
        }
        Relationships: []
      }
      friendships: {
        Row: {
          addressee_id: string | null
          created_at: string | null
          id: number
          requester_id: string | null
          status: string
          updated_at: string | null
        }
        Insert: {
          addressee_id?: string | null
          created_at?: string | null
          id?: number
          requester_id?: string | null
          status?: string
          updated_at?: string | null
        }
        Update: {
          addressee_id?: string | null
          created_at?: string | null
          id?: number
          requester_id?: string | null
          status?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      movies_cache: {
        Row: {
          backdrop_path: string | null
          created_at: string | null
          director: string | null
          genres: Json | null
          id: number
          imdb_id: string | null
          movie_cast: Json | null
          original_title: string | null
          overview: string | null
          popularity: number | null
          poster_path: string | null
          rating: number | null
          release_date: string | null
          runtime: number | null
          title: string
          tmdb_id: number
          trailer_key: string | null
          updated_at: string | null
          vote_count: number | null
        }
        Insert: {
          backdrop_path?: string | null
          created_at?: string | null
          director?: string | null
          genres?: Json | null
          id?: number
          imdb_id?: string | null
          movie_cast?: Json | null
          original_title?: string | null
          overview?: string | null
          popularity?: number | null
          poster_path?: string | null
          rating?: number | null
          release_date?: string | null
          runtime?: number | null
          title: string
          tmdb_id: number
          trailer_key?: string | null
          updated_at?: string | null
          vote_count?: number | null
        }
        Update: {
          backdrop_path?: string | null
          created_at?: string | null
          director?: string | null
          genres?: Json | null
          id?: number
          imdb_id?: string | null
          movie_cast?: Json | null
          original_title?: string | null
          overview?: string | null
          popularity?: number | null
          poster_path?: string | null
          rating?: number | null
          release_date?: string | null
          runtime?: number | null
          title?: string
          tmdb_id?: number
          trailer_key?: string | null
          updated_at?: string | null
          vote_count?: number | null
        }
        Relationships: []
      }
      notifications: {
        Row: {
          actor_id: string | null
          actor_name: string
          club_id: string | null
          club_name: string | null
          created_at: string
          event_key: string
          friendship_id: number | null
          id: number
          kind: string
          movie_id: number | null
          movie_title: string | null
          read_at: string | null
          recipient_id: string
          screening_id: string | null
          screening_response: string | null
        }
        Insert: {
          actor_id?: string | null
          actor_name: string
          club_id?: string | null
          club_name?: string | null
          created_at?: string
          event_key: string
          friendship_id?: number | null
          id?: never
          kind: string
          movie_id?: number | null
          movie_title?: string | null
          read_at?: string | null
          recipient_id: string
          screening_id?: string | null
          screening_response?: string | null
        }
        Update: {
          actor_id?: string | null
          actor_name?: string
          club_id?: string | null
          club_name?: string | null
          created_at?: string
          event_key?: string
          friendship_id?: number | null
          id?: never
          kind?: string
          movie_id?: number | null
          movie_title?: string | null
          read_at?: string | null
          recipient_id?: string
          screening_id?: string | null
          screening_response?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notifications_club_id_fkey"
            columns: ["club_id"]
            isOneToOne: false
            referencedRelation: "cineclubs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_friendship_id_fkey"
            columns: ["friendship_id"]
            isOneToOne: false
            referencedRelation: "friendships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_screening_id_fkey"
            columns: ["screening_id"]
            isOneToOne: false
            referencedRelation: "cineclub_screenings"
            referencedColumns: ["id"]
          },
        ]
      }
      user_blocks: {
        Row: {
          blocked_id: string | null
          blocker_id: string | null
          created_at: string | null
          id: number
        }
        Insert: {
          blocked_id?: string | null
          blocker_id?: string | null
          created_at?: string | null
          id?: number
        }
        Update: {
          blocked_id?: string | null
          blocker_id?: string | null
          created_at?: string | null
          id?: number
        }
        Relationships: []
      }
      user_movies: {
        Row: {
          date_added: string | null
          id: number
          movie_id: number
          notes: string | null
          platform: string | null
          rating: number | null
          review: string | null
          status: string
          user_id: string
          watch_date: string | null
        }
        Insert: {
          date_added?: string | null
          id?: number
          movie_id: number
          notes?: string | null
          platform?: string | null
          rating?: number | null
          review?: string | null
          status: string
          user_id: string
          watch_date?: string | null
        }
        Update: {
          date_added?: string | null
          id?: number
          movie_id?: number
          notes?: string | null
          platform?: string | null
          rating?: number | null
          review?: string | null
          status?: string
          user_id?: string
          watch_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_user_movies_movie_id"
            columns: ["movie_id"]
            isOneToOne: false
            referencedRelation: "movies_cache"
            referencedColumns: ["tmdb_id"]
          },
        ]
      }
      user_profiles: {
        Row: {
          avatar_data: string | null
          avatar_type: string | null
          avatar_url: string | null
          created_at: string | null
          display_name: string | null
          email: string | null
          id: string
          is_cineclub_member: boolean
          privacy_settings: Json | null
          updated_at: string | null
          user_id: string
        }
        Insert: {
          avatar_data?: string | null
          avatar_type?: string | null
          avatar_url?: string | null
          created_at?: string | null
          display_name?: string | null
          email?: string | null
          id?: string
          is_cineclub_member?: boolean
          privacy_settings?: Json | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          avatar_data?: string | null
          avatar_type?: string | null
          avatar_url?: string | null
          created_at?: string | null
          display_name?: string | null
          email?: string | null
          id?: string
          is_cineclub_member?: boolean
          privacy_settings?: Json | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      are_friends: {
        Args: { user1_uuid: string; user2_uuid: string }
        Returns: boolean
      }
      cancel_cineclub_screening: {
        Args: { screening_id_param: string }
        Returns: undefined
      }
      cancel_friend_request: {
        Args: { friendship_id_param: number }
        Returns: undefined
      }
      check_display_name_exists: {
        Args: { display_name_param: string }
        Returns: boolean
      }
      cineclub_screening_json: {
        Args: { screening_id_param: string }
        Returns: Json
      }
      create_cineclub: { Args: { name_param: string }; Returns: Json }
      emit_cineclub_screening_notification: {
        Args: {
          actor_param: string
          kind_param: string
          recipients_param: string[]
          response_param?: string
          screening_id_param: string
        }
        Returns: undefined
      }
      emit_club_notification: {
        Args: {
          actor_param: string
          club_param: string
          entity_param: string
          kind_param: string
          movie_param: number
          title_param: string
        }
        Returns: undefined
      }
      get_cineclub_film_screenings: {
        Args: { club_id_param: string; tmdb_id_param: number }
        Returns: Json
      }
      get_cineclub_members: {
        Args: { club_id_param: string }
        Returns: {
          avatar_data: string
          avatar_type: string
          avatar_url: string
          display_name: string
          role: string
          user_id: string
        }[]
      }
      get_cineclub_screening: {
        Args: { screening_id_param: string }
        Returns: Json
      }
      get_friend_movies: {
        Args: { friend_uuid: string }
        Returns: {
          backdrop_path: string
          date_added: string
          genres: Json
          list_status: string
          movie_id: number
          movie_rating: number
          original_title: string
          overview: string
          platform: string
          poster_path: string
          release_date: string
          review: string
          runtime: number
          title: string
          user_rating: number
          watch_date: string
        }[]
      }
      get_my_cineclubs: {
        Args: never
        Returns: {
          created_by: string
          id: string
          invite_code: string
          joined_at: string
          name: string
          role: string
        }[]
      }
      get_pending_requests: {
        Args: { user_uuid: string }
        Returns: {
          friendship_id: number
          request_date: string
          requester_avatar_data: string
          requester_avatar_type: string
          requester_display_name: string
          requester_email: string
          requester_id: string
          requester_privacy_settings: Json
        }[]
      }
      get_sent_friend_requests: {
        Args: { user_uuid: string }
        Returns: {
          addressee_avatar_data: string
          addressee_display_name: string
          addressee_email: string
          addressee_id: string
          friendship_id: number
          request_date: string
        }[]
      }
      get_user_friends: {
        Args: { user_uuid: string }
        Returns: {
          friend_avatar_data: string
          friend_avatar_type: string
          friend_display_name: string
          friend_email: string
          friend_id: string
          friend_privacy_settings: Json
          friendship_date: string
          friendship_id: number
          watched_count: number
          watchlist_count: number
        }[]
      }
      get_user_stats: { Args: { section_param?: string }; Returns: Json }
      is_cineclub_member:
        | { Args: never; Returns: boolean }
        | { Args: { club_id_param: string }; Returns: boolean }
      join_cineclub: { Args: { code_param: string }; Returns: Json }
      list_cineclub_screenings: {
        Args: { club_id_param: string; from_param: string; to_param: string }
        Returns: Json
      }
      list_notifications: {
        Args: {
          before_id_param?: number
          limit_param?: number
          unread_only_param?: boolean
        }
        Returns: Json
      }
      mark_all_notifications_read: { Args: never; Returns: undefined }
      mark_notification_read: {
        Args: { notification_id_param: number }
        Returns: undefined
      }
      remove_movie_status: {
        Args: { movie_id_param: number; status_param?: string }
        Returns: Json
      }
      respond_cineclub_screening: {
        Args: { response_param: string; screening_id_param: string }
        Returns: undefined
      }
      save_cineclub_screening: {
        Args: {
          club_id_param: string
          invite_all_param?: boolean
          location_param?: string
          participant_ids_param?: string[]
          screening_id_param?: string
          starts_at_param: string
          time_zone_param: string
          tmdb_id_param: number
        }
        Returns: string
      }
      save_movie_rating: {
        Args: {
          movie_id_param: number
          platform_param?: string
          rating_param: number
          review_param?: string
          watch_date_param?: string
        }
        Returns: Json
      }
      send_friend_request: {
        Args: { addressee_email: string }
        Returns: {
          addressee_id: string
          friendship_id: number
          friendship_status: string
          request_date: string
          requester_id: string
        }[]
      }
      set_movie_status: {
        Args: {
          date_added_param?: string
          movie_id_param: number
          notes_param?: string
          platform_param?: string
          status_param: string
          watch_date_param?: string
        }
        Returns: Json
      }
      valid_cineclub_screening_time_zone: {
        Args: { value_param: string }
        Returns: boolean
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
