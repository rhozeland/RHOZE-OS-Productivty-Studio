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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      access_codes: {
        Row: {
          active: boolean
          code: string
          created_at: string
          expires_at: string | null
          id: string
          max_uses: number | null
          note: string | null
          uses: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          code: string
          created_at?: string
          expires_at?: string | null
          id?: string
          max_uses?: number | null
          note?: string | null
          uses?: number
        }
        Update: {
          active?: boolean
          code?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          max_uses?: number | null
          note?: string | null
          uses?: number
        }
        Relationships: []
      }
      account_details: {
        Row: {
          account_type: string
          created_at: string
          details: NonNullable<Json>
          onboarding_step: number
          updated_at: string
          user_id: string
          verification_documents: string[]
          verification_note: string | null
          verification_reviewed_at: string | null
          verification_reviewed_by: string | null
          verification_status: string
          verification_submitted_at: string | null
        }
        ComputedFields: never
        Insert: {
          account_type: string
          created_at?: string
          details?: NonNullable<Json>
          onboarding_step?: number
          updated_at?: string
          user_id: string
          verification_documents?: string[]
          verification_note?: string | null
          verification_reviewed_at?: string | null
          verification_reviewed_by?: string | null
          verification_status?: string
          verification_submitted_at?: string | null
        }
        Update: {
          account_type?: string
          created_at?: string
          details?: NonNullable<Json>
          onboarding_step?: number
          updated_at?: string
          user_id?: string
          verification_documents?: string[]
          verification_note?: string | null
          verification_reviewed_at?: string | null
          verification_reviewed_by?: string | null
          verification_status?: string
          verification_submitted_at?: string | null
        }
        Relationships: []
      }
      account_links: {
        Row: {
          email: string
          last_handoff_at: string | null
          linked_at: string
          rhozeland_user_id: string
          rhozeos_user_id: string
        }
        ComputedFields: never
        Insert: {
          email: string
          last_handoff_at?: string | null
          linked_at?: string
          rhozeland_user_id: string
          rhozeos_user_id: string
        }
        Update: {
          email?: string
          last_handoff_at?: string | null
          linked_at?: string
          rhozeland_user_id?: string
          rhozeos_user_id?: string
        }
        Relationships: []
      }
      agreement_acceptances: {
        Row: {
          accepted_at: string
          agreement_version: string
          body_sha256: string
          id: string
          pledge_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string
          agreement_version: string
          body_sha256: string
          id?: string
          pledge_id: string
          user_id: string
        }
        Update: {
          accepted_at?: string
          agreement_version?: string
          body_sha256?: string
          id?: string
          pledge_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agreement_acceptances_agreement_version_fkey"
            columns: ["agreement_version"]
            isOneToOne: false
            referencedRelation: "agreement_versions"
            referencedColumns: ["version"]
          },
          {
            foreignKeyName: "agreement_acceptances_pledge_id_fkey"
            columns: ["pledge_id"]
            isOneToOne: true
            referencedRelation: "pledges"
            referencedColumns: ["id"]
          },
        ]
      }
      agreement_versions: {
        Row: {
          body_md: string
          body_sha256: string
          published_at: string
          version: string
        }
        ComputedFields: never
        Insert: {
          body_md: string
          body_sha256: string
          published_at?: string
          version: string
        }
        Update: {
          body_md?: string
          body_sha256?: string
          published_at?: string
          version?: string
        }
        Relationships: []
      }
      app_secrets: {
        Row: {
          name: string
          updated_at: string | null
          value: string
        }
        ComputedFields: never
        Insert: {
          name: string
          updated_at?: string | null
          value: string
        }
        Update: {
          name?: string
          updated_at?: string | null
          value?: string
        }
        Relationships: []
      }
      artist_announcements: {
        Row: {
          body: string
          created_at: string
          id: string
          image_url: string | null
          is_pinned: boolean
          link_url: string | null
          pinned_at: string | null
          published_at: string
          scheduled_for: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          image_url?: string | null
          is_pinned?: boolean
          link_url?: string | null
          pinned_at?: string | null
          published_at?: string
          scheduled_for?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          image_url?: string | null
          is_pinned?: boolean
          link_url?: string | null
          pinned_at?: string | null
          published_at?: string
          scheduled_for?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      artist_mint_verification_challenges: {
        Row: {
          consumed_at: string | null
          created_at: string
          creator_wallet: string
          expires_at: string
          id: string
          message: string
          mint_address: string
          token_ticker: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          consumed_at?: string | null
          created_at?: string
          creator_wallet: string
          expires_at: string
          id: string
          message: string
          mint_address: string
          token_ticker?: string | null
          user_id: string
        }
        Update: {
          consumed_at?: string | null
          created_at?: string
          creator_wallet?: string
          expires_at?: string
          id?: string
          message?: string
          mint_address?: string
          token_ticker?: string | null
          user_id?: string
        }
        Relationships: []
      }
      artist_verification_requests: {
        Row: {
          bio: string | null
          contact_email: string
          created_at: string
          decided_at: string | null
          id: string
          review_note: string | null
          reviewer_id: string | null
          social_links: NonNullable<Json>
          status: string
          updated_at: string
          user_id: string
          video_url: string | null
          wallet_address: string | null
        }
        ComputedFields: never
        Insert: {
          bio?: string | null
          contact_email: string
          created_at?: string
          decided_at?: string | null
          id?: string
          review_note?: string | null
          reviewer_id?: string | null
          social_links?: NonNullable<Json>
          status?: string
          updated_at?: string
          user_id: string
          video_url?: string | null
          wallet_address?: string | null
        }
        Update: {
          bio?: string | null
          contact_email?: string
          created_at?: string
          decided_at?: string | null
          id?: string
          review_note?: string | null
          reviewer_id?: string | null
          social_links?: NonNullable<Json>
          status?: string
          updated_at?: string
          user_id?: string
          video_url?: string | null
          wallet_address?: string | null
        }
        Relationships: []
      }
      backer_pass_tiers: {
        Row: {
          created_at: string
          id: string
          name: string
          perks: string | null
          price_sol: number
          project_id: string
          supply: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          perks?: string | null
          price_sol: number
          project_id: string
          supply?: number | null
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          perks?: string | null
          price_sol?: number
          project_id?: string
          supply?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "backer_pass_tiers_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      backer_passes: {
        Row: {
          backer_id: string
          backing_id: string | null
          created_at: string
          id: string
          network: string
          on_chain_mint: string | null
          pitch_id: string | null
          pledge_id: string | null
          project_id: string
          status: string
          tier_id: string | null
          wallet: string | null
        }
        ComputedFields: never
        Insert: {
          backer_id: string
          backing_id?: string | null
          created_at?: string
          id?: string
          network?: string
          on_chain_mint?: string | null
          pitch_id?: string | null
          pledge_id?: string | null
          project_id: string
          status?: string
          tier_id?: string | null
          wallet?: string | null
        }
        Update: {
          backer_id?: string
          backing_id?: string | null
          created_at?: string
          id?: string
          network?: string
          on_chain_mint?: string | null
          pitch_id?: string | null
          pledge_id?: string | null
          project_id?: string
          status?: string
          tier_id?: string | null
          wallet?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "backer_passes_backing_id_fkey"
            columns: ["backing_id"]
            isOneToOne: true
            referencedRelation: "backings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "backer_passes_pitch_id_fkey"
            columns: ["pitch_id"]
            isOneToOne: false
            referencedRelation: "pitches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "backer_passes_pledge_id_fkey"
            columns: ["pledge_id"]
            isOneToOne: false
            referencedRelation: "pledges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "backer_passes_tier_id_fkey"
            columns: ["tier_id"]
            isOneToOne: false
            referencedRelation: "backer_pass_tiers"
            referencedColumns: ["id"]
          },
        ]
      }
      backings: {
        Row: {
          amount_cad: number
          amount_sol: number
          amount_usd: number
          backer_id: string
          created_at: string
          failure_reason: string | null
          id: string
          input_amount: number
          input_currency: string
          lamports: number
          liquidity_pass: boolean | null
          mint: string | null
          network: string
          project_id: string
          quoted_at: string
          rate_sol_cad: number
          rate_sol_usd: number
          status: string
          tx_signature: string | null
          updated_at: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          amount_cad: number
          amount_sol: number
          amount_usd: number
          backer_id: string
          created_at?: string
          failure_reason?: string | null
          id?: string
          input_amount: number
          input_currency: string
          lamports: number
          liquidity_pass?: boolean | null
          mint?: string | null
          network?: string
          project_id: string
          quoted_at: string
          rate_sol_cad: number
          rate_sol_usd: number
          status?: string
          tx_signature?: string | null
          updated_at?: string
          verified_at?: string | null
        }
        Update: {
          amount_cad?: number
          amount_sol?: number
          amount_usd?: number
          backer_id?: string
          created_at?: string
          failure_reason?: string | null
          id?: string
          input_amount?: number
          input_currency?: string
          lamports?: number
          liquidity_pass?: boolean | null
          mint?: string | null
          network?: string
          project_id?: string
          quoted_at?: string
          rate_sol_cad?: number
          rate_sol_usd?: number
          status?: string
          tx_signature?: string | null
          updated_at?: string
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "backings_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      badges: {
        Row: {
          auto_criteria: Json | null
          badge_type: string
          color: string | null
          created_at: string
          description: string | null
          icon: string | null
          id: string
          label: string
          name: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          auto_criteria?: Json | null
          badge_type?: string
          color?: string | null
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          label: string
          name: string
          sort_order?: number
        }
        Update: {
          auto_criteria?: Json | null
          badge_type?: string
          color?: string | null
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          label?: string
          name?: string
          sort_order?: number
        }
        Relationships: []
      }
      bookings: {
        Row: {
          created_at: string
          duration_hours: number
          end_time: string
          id: string
          meeting_url: string | null
          notes: string | null
          project_id: string | null
          service_id: string | null
          staff_member_id: string | null
          start_time: string
          status: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_hours?: number
          end_time: string
          id?: string
          meeting_url?: string | null
          notes?: string | null
          project_id?: string | null
          service_id?: string | null
          staff_member_id?: string | null
          start_time: string
          status?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          duration_hours?: number
          end_time?: string
          id?: string
          meeting_url?: string | null
          notes?: string | null
          project_id?: string | null
          service_id?: string | null
          staff_member_id?: string | null
          start_time?: string
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookings_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_staff_member_id_fkey"
            columns: ["staff_member_id"]
            isOneToOne: false
            referencedRelation: "staff_members"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_events: {
        Row: {
          attendees: string[]
          color: string | null
          created_at: string
          description: string | null
          end_time: string
          id: string
          project_id: string | null
          reminder_minutes: number | null
          start_time: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attendees?: string[]
          color?: string | null
          created_at?: string
          description?: string | null
          end_time: string
          id?: string
          project_id?: string | null
          reminder_minutes?: number | null
          start_time: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          attendees?: string[]
          color?: string | null
          created_at?: string
          description?: string | null
          end_time?: string
          id?: string
          project_id?: string | null
          reminder_minutes?: number | null
          start_time?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_events_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      canvas_cards: {
        Row: {
          contract_id: string | null
          created_at: string
          created_by: string
          deliverable_id: string | null
          goal_id: string | null
          h: number
          id: string
          kind: string
          lane: string
          payload: NonNullable<Json>
          project_id: string
          updated_at: string
          w: number
          work_attachment_id: string | null
          x: number
          y: number
        }
        ComputedFields: never
        Insert: {
          contract_id?: string | null
          created_at?: string
          created_by?: string
          deliverable_id?: string | null
          goal_id?: string | null
          h?: number
          id?: string
          kind: string
          lane?: string
          payload?: NonNullable<Json>
          project_id: string
          updated_at?: string
          w?: number
          work_attachment_id?: string | null
          x?: number
          y?: number
        }
        Update: {
          contract_id?: string | null
          created_at?: string
          created_by?: string
          deliverable_id?: string | null
          goal_id?: string | null
          h?: number
          id?: string
          kind?: string
          lane?: string
          payload?: NonNullable<Json>
          project_id?: string
          updated_at?: string
          w?: number
          work_attachment_id?: string | null
          x?: number
          y?: number
        }
        Relationships: [
          {
            foreignKeyName: "canvas_cards_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "project_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "canvas_cards_deliverable_id_fkey"
            columns: ["deliverable_id"]
            isOneToOne: false
            referencedRelation: "project_deliverables"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "canvas_cards_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "project_goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "canvas_cards_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "canvas_cards_work_attachment_id_fkey"
            columns: ["work_attachment_id"]
            isOneToOne: false
            referencedRelation: "work_attachments"
            referencedColumns: ["id"]
          },
        ]
      }
      capital_advance_events: {
        Row: {
          actor_id: string | null
          created_at: string
          event_type: string
          from_status:
            | Database["public"]["Enums"]["capital_advance_status"]
            | null
          id: string
          metadata: NonNullable<Json>
          note: string | null
          request_id: string
          to_status:
            | Database["public"]["Enums"]["capital_advance_status"]
            | null
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          event_type: string
          from_status?:
            | Database["public"]["Enums"]["capital_advance_status"]
            | null
          id?: string
          metadata?: NonNullable<Json>
          note?: string | null
          request_id: string
          to_status?:
            | Database["public"]["Enums"]["capital_advance_status"]
            | null
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          event_type?: string
          from_status?:
            | Database["public"]["Enums"]["capital_advance_status"]
            | null
          id?: string
          metadata?: NonNullable<Json>
          note?: string | null
          request_id?: string
          to_status?:
            | Database["public"]["Enums"]["capital_advance_status"]
            | null
        }
        Relationships: [
          {
            foreignKeyName: "capital_advance_events_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "capital_advance_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      capital_advance_requests: {
        Row: {
          admin_note: string | null
          applicant_note: string | null
          collateral_score: number | null
          created_at: string
          funded_amount: number | null
          funded_at: string | null
          id: string
          requested_amount: number
          reviewed_at: string | null
          reviewed_by: string | null
          signal_snapshot: NonNullable<Json>
          status: Database["public"]["Enums"]["capital_advance_status"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_note?: string | null
          applicant_note?: string | null
          collateral_score?: number | null
          created_at?: string
          funded_amount?: number | null
          funded_at?: string | null
          id?: string
          requested_amount: number
          reviewed_at?: string | null
          reviewed_by?: string | null
          signal_snapshot?: NonNullable<Json>
          status?: Database["public"]["Enums"]["capital_advance_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          admin_note?: string | null
          applicant_note?: string | null
          collateral_score?: number | null
          created_at?: string
          funded_amount?: number | null
          funded_at?: string | null
          id?: string
          requested_amount?: number
          reviewed_at?: string | null
          reviewed_by?: string | null
          signal_snapshot?: NonNullable<Json>
          status?: Database["public"]["Enums"]["capital_advance_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      capital_underwriting_rules: {
        Row: {
          advance_cap: number
          anchored_score_per_work: number
          base_advance_ratio: number
          diversification_floor_per_work: number
          id: number
          min_advance_amount: number
          min_anchored_works: number
          min_settled_events: number
          provenance_bonus_max: number
          revenue_score_target: number
          score_weight_anchored: number
          score_weight_provenance: number
          score_weight_revenue: number
          score_weight_tenure: number
          tenure_floor_mult: number
          tenure_full_months: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          advance_cap?: number
          anchored_score_per_work?: number
          base_advance_ratio?: number
          diversification_floor_per_work?: number
          id?: number
          min_advance_amount?: number
          min_anchored_works?: number
          min_settled_events?: number
          provenance_bonus_max?: number
          revenue_score_target?: number
          score_weight_anchored?: number
          score_weight_provenance?: number
          score_weight_revenue?: number
          score_weight_tenure?: number
          tenure_floor_mult?: number
          tenure_full_months?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          advance_cap?: number
          anchored_score_per_work?: number
          base_advance_ratio?: number
          diversification_floor_per_work?: number
          id?: number
          min_advance_amount?: number
          min_anchored_works?: number
          min_settled_events?: number
          provenance_bonus_max?: number
          revenue_score_target?: number
          score_weight_anchored?: number
          score_weight_provenance?: number
          score_weight_revenue?: number
          score_weight_tenure?: number
          tenure_floor_mult?: number
          tenure_full_months?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      capital_underwriting_rules_audit: {
        Row: {
          changed_at: string
          changed_by: string | null
          changed_fields: string[]
          id: string
          new_values: NonNullable<Json>
          old_values: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          changed_by?: string | null
          changed_fields?: string[]
          id?: string
          new_values: NonNullable<Json>
          old_values: NonNullable<Json>
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          changed_fields?: string[]
          id?: string
          new_values?: NonNullable<Json>
          old_values?: NonNullable<Json>
        }
        Relationships: []
      }
      chat_group_members: {
        Row: {
          group_id: string
          id: string
          joined_at: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          group_id: string
          id?: string
          joined_at?: string
          role?: string
          user_id: string
        }
        Update: {
          group_id?: string
          id?: string
          joined_at?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "chat_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_group_messages: {
        Row: {
          content: string
          created_at: string
          group_id: string
          id: string
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          group_id: string
          id?: string
          sender_id: string
        }
        Update: {
          content?: string
          created_at?: string
          group_id?: string
          id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_group_messages_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "chat_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_groups: {
        Row: {
          avatar_url: string | null
          created_at: string
          creator_id: string
          id: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          creator_id: string
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          creator_id?: string
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      coin_hold_snapshots: {
        Row: {
          last_30d_reward_at: string | null
          last_7d_reward_at: string | null
          launch_id: string
          snapshot_balance: number
          updated_at: string
          user_id: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          last_30d_reward_at?: string | null
          last_7d_reward_at?: string | null
          launch_id: string
          snapshot_balance: number
          updated_at?: string
          user_id: string
          window_start?: string
        }
        Update: {
          last_30d_reward_at?: string | null
          last_7d_reward_at?: string | null
          launch_id?: string
          snapshot_balance?: number
          updated_at?: string
          user_id?: string
          window_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "coin_hold_snapshots_launch_id_fkey"
            columns: ["launch_id"]
            isOneToOne: false
            referencedRelation: "coin_launches"
            referencedColumns: ["id"]
          },
        ]
      }
      coin_holdings: {
        Row: {
          balance: number
          launch_id: string
          sol_invested: number
          trader_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          balance?: number
          launch_id: string
          sol_invested?: number
          trader_id: string
          updated_at?: string
        }
        Update: {
          balance?: number
          launch_id?: string
          sol_invested?: number
          trader_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "coin_holdings_launch_id_fkey"
            columns: ["launch_id"]
            isOneToOne: false
            referencedRelation: "coin_launches"
            referencedColumns: ["id"]
          },
        ]
      }
      coin_interest: {
        Row: {
          created_at: string
          email: string
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
        }
        Relationships: []
      }
      coin_launches: {
        Row: {
          created_at: string
          creator_fee_bps: number
          creator_fees_earned: number
          creator_id: string
          creator_payout_rhoze: number
          description: string | null
          event_id: string | null
          graduated_at: string | null
          graduation_sol_target: number
          holder_bonus_rhoze: number
          id: string
          image_url: string | null
          lp_lock_months: number
          mint_address: string | null
          name: string
          platform_fee_bps: number
          platform_fees_earned: number
          raydium_pool: string | null
          real_sol_reserves: number
          real_token_reserves: number
          space_id: string | null
          status: string
          ticker: string
          total_supply: number
          updated_at: string
          virtual_sol_reserves: number
          virtual_token_reserves: number
          work_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          creator_fee_bps?: number
          creator_fees_earned?: number
          creator_id: string
          creator_payout_rhoze?: number
          description?: string | null
          event_id?: string | null
          graduated_at?: string | null
          graduation_sol_target?: number
          holder_bonus_rhoze?: number
          id?: string
          image_url?: string | null
          lp_lock_months?: number
          mint_address?: string | null
          name: string
          platform_fee_bps?: number
          platform_fees_earned?: number
          raydium_pool?: string | null
          real_sol_reserves?: number
          real_token_reserves?: number
          space_id?: string | null
          status?: string
          ticker: string
          total_supply?: number
          updated_at?: string
          virtual_sol_reserves?: number
          virtual_token_reserves?: number
          work_id?: string | null
        }
        Update: {
          created_at?: string
          creator_fee_bps?: number
          creator_fees_earned?: number
          creator_id?: string
          creator_payout_rhoze?: number
          description?: string | null
          event_id?: string | null
          graduated_at?: string | null
          graduation_sol_target?: number
          holder_bonus_rhoze?: number
          id?: string
          image_url?: string | null
          lp_lock_months?: number
          mint_address?: string | null
          name?: string
          platform_fee_bps?: number
          platform_fees_earned?: number
          raydium_pool?: string | null
          real_sol_reserves?: number
          real_token_reserves?: number
          space_id?: string | null
          status?: string
          ticker?: string
          total_supply?: number
          updated_at?: string
          virtual_sol_reserves?: number
          virtual_token_reserves?: number
          work_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "coin_launches_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coin_launches_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "studios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coin_launches_work_id_fkey"
            columns: ["work_id"]
            isOneToOne: false
            referencedRelation: "works"
            referencedColumns: ["id"]
          },
        ]
      }
      coin_swap_ledger: {
        Row: {
          created_at: string
          id: string
          launch_id: string
          price_per_token: number
          rhoze_amount: number
          rhoze_balance_after: number
          rhoze_fee: number
          side: string
          token_amount: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          launch_id: string
          price_per_token: number
          rhoze_amount: number
          rhoze_balance_after: number
          rhoze_fee?: number
          side: string
          token_amount: number
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          launch_id?: string
          price_per_token?: number
          rhoze_amount?: number
          rhoze_balance_after?: number
          rhoze_fee?: number
          side?: string
          token_amount?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "coin_swap_ledger_launch_id_fkey"
            columns: ["launch_id"]
            isOneToOne: false
            referencedRelation: "coin_launches"
            referencedColumns: ["id"]
          },
        ]
      }
      coin_trades: {
        Row: {
          created_at: string
          fee_sol: number
          id: string
          launch_id: string
          price_per_token: number
          side: string
          sol_amount: number
          token_amount: number
          trader_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fee_sol?: number
          id?: string
          launch_id: string
          price_per_token: number
          side: string
          sol_amount: number
          token_amount: number
          trader_id: string
        }
        Update: {
          created_at?: string
          fee_sol?: number
          id?: string
          launch_id?: string
          price_per_token?: number
          side?: string
          sol_amount?: number
          token_amount?: number
          trader_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "coin_trades_launch_id_fkey"
            columns: ["launch_id"]
            isOneToOne: false
            referencedRelation: "coin_launches"
            referencedColumns: ["id"]
          },
        ]
      }
      community_events: {
        Row: {
          id: string
          open_to_all: boolean
          place: string | null
          starts_at: string | null
          title: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          open_to_all?: boolean
          place?: string | null
          starts_at?: string | null
          title: string
          url?: string | null
        }
        Update: {
          id?: string
          open_to_all?: boolean
          place?: string | null
          starts_at?: string | null
          title?: string
          url?: string | null
        }
        Relationships: []
      }
      community_participation_points: {
        Row: {
          created_at: string
          id: string
          points: number
          reason: string | null
          submission_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          points: number
          reason?: string | null
          submission_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          points?: number
          reason?: string | null
          submission_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_participation_points_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "community_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      community_roles: {
        Row: {
          granted_at: string
          public_credit: boolean
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          granted_at?: string
          public_credit?: boolean
          role: string
          user_id: string
        }
        Update: {
          granted_at?: string
          public_credit?: boolean
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      community_submissions: {
        Row: {
          id: string
          kind: string
          note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          url: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          kind: string
          note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          url?: string | null
          user_id: string
        }
        Update: {
          id?: string
          kind?: string
          note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          url?: string | null
          user_id?: string
        }
        Relationships: []
      }
      community_transparency_entries: {
        Row: {
          approved_by: string | null
          happened_at: string | null
          id: string
          kind: string
          label: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          approved_by?: string | null
          happened_at?: string | null
          id?: string
          kind: string
          label: string
          url?: string | null
        }
        Update: {
          approved_by?: string | null
          happened_at?: string | null
          id?: string
          kind?: string
          label?: string
          url?: string | null
        }
        Relationships: []
      }
      completion_receipts: {
        Row: {
          amount_cad: number
          cad_sol_rate: number | null
          id: string
          milestone_id: string
          pitch_id: string
          proof: string
          rate_at: string | null
          verified_at: string
          verified_by: string
        }
        ComputedFields: never
        Insert: {
          amount_cad: number
          cad_sol_rate?: number | null
          id?: string
          milestone_id: string
          pitch_id: string
          proof: string
          rate_at?: string | null
          verified_at?: string
          verified_by: string
        }
        Update: {
          amount_cad?: number
          cad_sol_rate?: number | null
          id?: string
          milestone_id?: string
          pitch_id?: string
          proof?: string
          rate_at?: string | null
          verified_at?: string
          verified_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "completion_receipts_milestone_id_fkey"
            columns: ["milestone_id"]
            isOneToOne: true
            referencedRelation: "pitch_milestones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "completion_receipts_pitch_id_fkey"
            columns: ["pitch_id"]
            isOneToOne: false
            referencedRelation: "pitches"
            referencedColumns: ["id"]
          },
        ]
      }
      concierge_requests: {
        Row: {
          attachments: NonNullable<Json>
          budget_range: string | null
          category: string | null
          client_id: string
          contact_email: string | null
          converted_project_id: string | null
          created_at: string
          deadline: string | null
          id: string
          outcome: string | null
          proposal_notes: string | null
          scoped_budget_cents: number | null
          scoped_by: string | null
          scoped_team_ids: string[]
          splitter_address: string | null
          status: Database["public"]["Enums"]["concierge_status"]
          summary: string
          tier: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attachments?: NonNullable<Json>
          budget_range?: string | null
          category?: string | null
          client_id: string
          contact_email?: string | null
          converted_project_id?: string | null
          created_at?: string
          deadline?: string | null
          id?: string
          outcome?: string | null
          proposal_notes?: string | null
          scoped_budget_cents?: number | null
          scoped_by?: string | null
          scoped_team_ids?: string[]
          splitter_address?: string | null
          status?: Database["public"]["Enums"]["concierge_status"]
          summary: string
          tier?: string
          updated_at?: string
        }
        Update: {
          attachments?: NonNullable<Json>
          budget_range?: string | null
          category?: string | null
          client_id?: string
          contact_email?: string | null
          converted_project_id?: string | null
          created_at?: string
          deadline?: string | null
          id?: string
          outcome?: string | null
          proposal_notes?: string | null
          scoped_budget_cents?: number | null
          scoped_by?: string | null
          scoped_team_ids?: string[]
          splitter_address?: string | null
          status?: Database["public"]["Enums"]["concierge_status"]
          summary?: string
          tier?: string
          updated_at?: string
        }
        Relationships: []
      }
      connections: {
        Row: {
          created_at: string
          follower_id: string
          following_id: string
          id: string
          status: string
          type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          follower_id: string
          following_id: string
          id?: string
          status?: string
          type?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          follower_id?: string
          following_id?: string
          id?: string
          status?: string
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      contribution_proofs: {
        Row: {
          action_type: string
          anchored_at: string | null
          created_at: string
          id: string
          metadata: Json | null
          reference_id: string | null
          solana_signature: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action_type: string
          anchored_at?: string | null
          created_at?: string
          id?: string
          metadata?: Json | null
          reference_id?: string | null
          solana_signature?: string | null
          user_id: string
        }
        Update: {
          action_type?: string
          anchored_at?: string | null
          created_at?: string
          id?: string
          metadata?: Json | null
          reference_id?: string | null
          solana_signature?: string | null
          user_id?: string
        }
        Relationships: []
      }
      creator_availability: {
        Row: {
          created_at: string
          end_time: string
          id: string
          notes: string | null
          start_time: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          end_time: string
          id?: string
          notes?: string | null
          start_time: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          end_time?: string
          id?: string
          notes?: string | null
          start_time?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      creator_availability_recurring: {
        Row: {
          created_at: string
          end_minute: number
          id: string
          start_minute: number
          updated_at: string
          user_id: string
          weekday: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          end_minute: number
          id?: string
          start_minute: number
          updated_at?: string
          user_id: string
          weekday: number
        }
        Update: {
          created_at?: string
          end_minute?: number
          id?: string
          start_minute?: number
          updated_at?: string
          user_id?: string
          weekday?: number
        }
        Relationships: []
      }
      creator_subscription_tiers: {
        Row: {
          active: boolean
          created_at: string
          creator_id: string
          id: string
          monthly_price_usd: number
          perks: NonNullable<Json>
          stripe_price_id: string | null
          tier: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          creator_id: string
          id?: string
          monthly_price_usd: number
          perks?: NonNullable<Json>
          stripe_price_id?: string | null
          tier: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          creator_id?: string
          id?: string
          monthly_price_usd?: number
          perks?: NonNullable<Json>
          stripe_price_id?: string | null
          tier?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "creator_subscription_tiers_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "creator_tokens_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creator_subscription_tiers_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      creator_subscriptions: {
        Row: {
          canceled_at: string | null
          created_at: string
          creator_id: string
          current_period_end: string | null
          current_period_start: string | null
          id: string
          monthly_price_usd: number
          status: string
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          subscriber_id: string
          tier: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          canceled_at?: string | null
          created_at?: string
          creator_id: string
          current_period_end?: string | null
          current_period_start?: string | null
          id?: string
          monthly_price_usd: number
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          subscriber_id: string
          tier: string
          updated_at?: string
        }
        Update: {
          canceled_at?: string | null
          created_at?: string
          creator_id?: string
          current_period_end?: string | null
          current_period_start?: string | null
          id?: string
          monthly_price_usd?: number
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          subscriber_id?: string
          tier?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "creator_subscriptions_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "creator_tokens_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creator_subscriptions_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creator_subscriptions_subscriber_id_fkey"
            columns: ["subscriber_id"]
            isOneToOne: false
            referencedRelation: "creator_tokens_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creator_subscriptions_subscriber_id_fkey"
            columns: ["subscriber_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      creator_tips: {
        Row: {
          amount_cents: number
          created_at: string
          creator_id: string
          currency: string
          environment: string
          id: string
          message: string | null
          paid_at: string | null
          status: string
          stripe_payment_intent: string | null
          stripe_session_id: string | null
          tipper_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          created_at?: string
          creator_id: string
          currency?: string
          environment?: string
          id?: string
          message?: string | null
          paid_at?: string | null
          status?: string
          stripe_payment_intent?: string | null
          stripe_session_id?: string | null
          tipper_id?: string | null
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          creator_id?: string
          currency?: string
          environment?: string
          id?: string
          message?: string | null
          paid_at?: string | null
          status?: string
          stripe_payment_intent?: string | null
          stripe_session_id?: string | null
          tipper_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "creator_tips_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "creator_tokens_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "creator_tips_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      creator_token_grants: {
        Row: {
          balance: number
          created_at: string
          creator_id: string
          expires_at: string
          id: string
          mint_address: string
          updated_at: string
          user_id: string
          wallet_address: string
        }
        ComputedFields: never
        Insert: {
          balance?: number
          created_at?: string
          creator_id: string
          expires_at: string
          id?: string
          mint_address: string
          updated_at?: string
          user_id: string
          wallet_address: string
        }
        Update: {
          balance?: number
          created_at?: string
          creator_id?: string
          expires_at?: string
          id?: string
          mint_address?: string
          updated_at?: string
          user_id?: string
          wallet_address?: string
        }
        Relationships: []
      }
      creator_tokens: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          id: string
          is_primary: boolean
          mint_address: string
          name: string | null
          reject_reason: string | null
          status: string
          ticker: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          id?: string
          is_primary?: boolean
          mint_address: string
          name?: string | null
          reject_reason?: string | null
          status?: string
          ticker: string
          updated_at?: string
          user_id: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          id?: string
          is_primary?: boolean
          mint_address?: string
          name?: string | null
          reject_reason?: string | null
          status?: string
          ticker?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      credit_transactions: {
        Row: {
          amount: number
          created_at: string
          description: string | null
          id: string
          payment_method: string | null
          payment_reference: string | null
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          description?: string | null
          id?: string
          payment_method?: string | null
          payment_reference?: string | null
          type?: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          description?: string | null
          id?: string
          payment_method?: string | null
          payment_reference?: string | null
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      crypto_claims: {
        Row: {
          completed_at: string | null
          created_at: string
          credits: number
          error_message: string | null
          id: string
          last_valid_block_height: number | null
          request_id: string
          signature: string | null
          signed_transaction: string | null
          status: string
          user_id: string
          wallet_address: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          credits: number
          error_message?: string | null
          id?: string
          last_valid_block_height?: number | null
          request_id: string
          signature?: string | null
          signed_transaction?: string | null
          status?: string
          user_id: string
          wallet_address: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          credits?: number
          error_message?: string | null
          id?: string
          last_valid_block_height?: number | null
          request_id?: string
          signature?: string | null
          signed_transaction?: string | null
          status?: string
          user_id?: string
          wallet_address?: string
        }
        Relationships: []
      }
      curator_invites: {
        Row: {
          created_at: string
          id: string
          invitee_id: string
          inviter_id: string
          message: string | null
          pct: number
          responded_at: string | null
          split_config_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          invitee_id: string
          inviter_id: string
          message?: string | null
          pct?: number
          responded_at?: string | null
          split_config_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          invitee_id?: string
          inviter_id?: string
          message?: string | null
          pct?: number
          responded_at?: string | null
          split_config_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "curator_invites_split_config_id_fkey"
            columns: ["split_config_id"]
            isOneToOne: false
            referencedRelation: "revenue_split_configs"
            referencedColumns: ["id"]
          },
        ]
      }
      distribution_handoffs: {
        Row: {
          coin_mint: string | null
          cover_url: string | null
          created_at: string
          creator_name: string | null
          external_project_id: string | null
          goal_cad: number | null
          id: string
          imported_at: string | null
          pitch: string | null
          pitch_id: string | null
          project_id: string | null
          published: boolean
          roadmap: NonNullable<Json>
          slug: string | null
          source: string
          source_url: string | null
          team: NonNullable<Json>
          title: string
          tokenized: boolean
        }
        ComputedFields: never
        Insert: {
          coin_mint?: string | null
          cover_url?: string | null
          created_at?: string
          creator_name?: string | null
          external_project_id?: string | null
          goal_cad?: number | null
          id?: string
          imported_at?: string | null
          pitch?: string | null
          pitch_id?: string | null
          project_id?: string | null
          published?: boolean
          roadmap?: NonNullable<Json>
          slug?: string | null
          source?: string
          source_url?: string | null
          team?: NonNullable<Json>
          title: string
          tokenized?: boolean
        }
        Update: {
          coin_mint?: string | null
          cover_url?: string | null
          created_at?: string
          creator_name?: string | null
          external_project_id?: string | null
          goal_cad?: number | null
          id?: string
          imported_at?: string | null
          pitch?: string | null
          pitch_id?: string | null
          project_id?: string | null
          published?: boolean
          roadmap?: NonNullable<Json>
          slug?: string | null
          source?: string
          source_url?: string | null
          team?: NonNullable<Json>
          title?: string
          tokenized?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "distribution_handoffs_pitch_id_fkey"
            columns: ["pitch_id"]
            isOneToOne: false
            referencedRelation: "pitches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "distribution_handoffs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      distribution_posts: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          project_id: string
          supporters_only: boolean
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          created_at?: string
          id?: string
          project_id: string
          supporters_only?: boolean
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          project_id?: string
          supporters_only?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "distribution_posts_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      drop_room_members: {
        Row: {
          id: string
          joined_at: string
          room_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          joined_at?: string
          room_id: string
          user_id: string
        }
        Update: {
          id?: string
          joined_at?: string
          room_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "drop_room_members_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "drop_rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      drop_room_posts: {
        Row: {
          content: string
          created_at: string
          file_url: string | null
          id: string
          post_type: string
          room_id: string
          upvotes: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          file_url?: string | null
          id?: string
          post_type?: string
          room_id: string
          upvotes?: number
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          file_url?: string | null
          id?: string
          post_type?: string
          room_id?: string
          upvotes?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "drop_room_posts_room_id_fkey"
            columns: ["room_id"]
            isOneToOne: false
            referencedRelation: "drop_rooms"
            referencedColumns: ["id"]
          },
        ]
      }
      drop_rooms: {
        Row: {
          allow_spectators: boolean
          category: string
          cover_color: string | null
          created_at: string
          created_by: string
          description: string | null
          enable_recording: boolean
          enable_video: boolean
          expires_at: string
          id: string
          is_active: boolean
          max_members: number | null
          project_id: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          allow_spectators?: boolean
          category?: string
          cover_color?: string | null
          created_at?: string
          created_by: string
          description?: string | null
          enable_recording?: boolean
          enable_video?: boolean
          expires_at: string
          id?: string
          is_active?: boolean
          max_members?: number | null
          project_id?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          allow_spectators?: boolean
          category?: string
          cover_color?: string | null
          created_at?: string
          created_by?: string
          description?: string | null
          enable_recording?: boolean
          enable_video?: boolean
          expires_at?: string
          id?: string
          is_active?: boolean
          max_members?: number | null
          project_id?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "drop_rooms_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      escrow_transactions: {
        Row: {
          amount: number
          contract_id: string
          created_at: string
          description: string | null
          from_user_id: string
          id: string
          milestone_id: string | null
          status: string
          to_user_id: string | null
          type: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          contract_id: string
          created_at?: string
          description?: string | null
          from_user_id: string
          id?: string
          milestone_id?: string | null
          status?: string
          to_user_id?: string | null
          type?: string
        }
        Update: {
          amount?: number
          contract_id?: string
          created_at?: string
          description?: string | null
          from_user_id?: string
          id?: string
          milestone_id?: string | null
          status?: string
          to_user_id?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "escrow_transactions_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "project_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "escrow_transactions_milestone_id_fkey"
            columns: ["milestone_id"]
            isOneToOne: false
            referencedRelation: "project_milestones"
            referencedColumns: ["id"]
          },
        ]
      }
      event_artifacts: {
        Row: {
          anchored_at: string | null
          caption: string | null
          created_at: string
          event_id: string
          file_name: string
          file_size: number | null
          file_type: string | null
          file_url: string
          id: string
          sha256_hash: string | null
          solana_signature: string | null
          uploader_id: string
        }
        ComputedFields: never
        Insert: {
          anchored_at?: string | null
          caption?: string | null
          created_at?: string
          event_id: string
          file_name: string
          file_size?: number | null
          file_type?: string | null
          file_url: string
          id?: string
          sha256_hash?: string | null
          solana_signature?: string | null
          uploader_id: string
        }
        Update: {
          anchored_at?: string | null
          caption?: string | null
          created_at?: string
          event_id?: string
          file_name?: string
          file_size?: number | null
          file_type?: string | null
          file_url?: string
          id?: string
          sha256_hash?: string | null
          solana_signature?: string | null
          uploader_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_artifacts_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_attendance_claims: {
        Row: {
          anchor_last_error: string | null
          anchored_at: string | null
          created_at: string
          id: string
          luma_url: string
          memo_signature: string | null
          profile_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          anchor_last_error?: string | null
          anchored_at?: string | null
          created_at?: string
          id?: string
          luma_url: string
          memo_signature?: string | null
          profile_id: string
          user_id: string
        }
        Update: {
          anchor_last_error?: string | null
          anchored_at?: string | null
          created_at?: string
          id?: string
          luma_url?: string
          memo_signature?: string | null
          profile_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_attendance_claims_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "creator_tokens_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_attendance_claims_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      event_check_ins: {
        Row: {
          id: string
          method: string
          scanned_at: string
          scanned_by: string
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          method?: string
          scanned_at?: string
          scanned_by: string
          ticket_id: string
        }
        Update: {
          id?: string
          method?: string
          scanned_at?: string
          scanned_by?: string
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_check_ins_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "event_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      event_collaborators: {
        Row: {
          created_at: string
          event_id: string
          id: string
          invited_by: string
          role: Database["public"]["Enums"]["event_collaborator_role"]
          status: Database["public"]["Enums"]["event_collaborator_status"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          id?: string
          invited_by: string
          role?: Database["public"]["Enums"]["event_collaborator_role"]
          status?: Database["public"]["Enums"]["event_collaborator_status"]
          user_id: string
        }
        Update: {
          created_at?: string
          event_id?: string
          id?: string
          invited_by?: string
          role?: Database["public"]["Enums"]["event_collaborator_role"]
          status?: Database["public"]["Enums"]["event_collaborator_status"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_collaborators_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_media: {
        Row: {
          caption: string | null
          created_at: string
          event_id: string
          id: string
          media_type: string
          sort_order: number
          thumbnail_url: string | null
          uploaded_by: string
          url: string
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          created_at?: string
          event_id: string
          id?: string
          media_type: string
          sort_order?: number
          thumbnail_url?: string | null
          uploaded_by: string
          url: string
        }
        Update: {
          caption?: string | null
          created_at?: string
          event_id?: string
          id?: string
          media_type?: string
          sort_order?: number
          thumbnail_url?: string | null
          uploaded_by?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_media_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_ticket_settlements: {
        Row: {
          buyer_id: string
          created_at: string
          currency: string
          event_id: string
          gross_amount: number
          host_amount: number
          host_id: string
          id: string
          payment_reference: string | null
          platform_amount: number
          reserve_amount: number | null
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          buyer_id: string
          created_at?: string
          currency: string
          event_id: string
          gross_amount: number
          host_amount: number
          host_id: string
          id?: string
          payment_reference?: string | null
          platform_amount: number
          reserve_amount?: number | null
          ticket_id: string
        }
        Update: {
          buyer_id?: string
          created_at?: string
          currency?: string
          event_id?: string
          gross_amount?: number
          host_amount?: number
          host_id?: string
          id?: string
          payment_reference?: string | null
          platform_amount?: number
          reserve_amount?: number | null
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_ticket_settlements_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_ticket_settlements_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "event_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      event_ticket_tiers: {
        Row: {
          created_at: string
          currency_code: string
          description: string | null
          event_id: string
          id: string
          is_active: boolean
          name: string
          price_rhoze: number | null
          price_usd: number | null
          quantity_sold: number
          quantity_total: number | null
          sale_ends_at: string | null
          sale_starts_at: string | null
          sort_order: number
          tier_kind: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency_code?: string
          description?: string | null
          event_id: string
          id?: string
          is_active?: boolean
          name: string
          price_rhoze?: number | null
          price_usd?: number | null
          quantity_sold?: number
          quantity_total?: number | null
          sale_ends_at?: string | null
          sale_starts_at?: string | null
          sort_order?: number
          tier_kind?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          currency_code?: string
          description?: string | null
          event_id?: string
          id?: string
          is_active?: boolean
          name?: string
          price_rhoze?: number | null
          price_usd?: number | null
          quantity_sold?: number
          quantity_total?: number | null
          sale_ends_at?: string | null
          sale_starts_at?: string | null
          sort_order?: number
          tier_kind?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_ticket_tiers_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_tickets: {
        Row: {
          amount_paid: number
          anchor_attempts: number
          anchor_last_attempt_at: string | null
          anchor_last_error: string | null
          anchor_proof_id: string | null
          anchored_at: string | null
          approved_at: string | null
          approved_by: string | null
          attendance_hash: string | null
          checked_in_at: string | null
          event_id: string
          guest_email: string | null
          guest_name: string | null
          holder_id: string
          id: string
          issued_at: string
          metadata: NonNullable<Json>
          payment_reference: string | null
          purchase_currency: Database["public"]["Enums"]["event_purchase_currency"]
          qr_token: string
          requested_at: string | null
          solana_signature: string | null
          status: Database["public"]["Enums"]["event_ticket_status"]
          tier_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount_paid?: number
          anchor_attempts?: number
          anchor_last_attempt_at?: string | null
          anchor_last_error?: string | null
          anchor_proof_id?: string | null
          anchored_at?: string | null
          approved_at?: string | null
          approved_by?: string | null
          attendance_hash?: string | null
          checked_in_at?: string | null
          event_id: string
          guest_email?: string | null
          guest_name?: string | null
          holder_id: string
          id?: string
          issued_at?: string
          metadata?: NonNullable<Json>
          payment_reference?: string | null
          purchase_currency?: Database["public"]["Enums"]["event_purchase_currency"]
          qr_token: string
          requested_at?: string | null
          solana_signature?: string | null
          status?: Database["public"]["Enums"]["event_ticket_status"]
          tier_id?: string | null
        }
        Update: {
          amount_paid?: number
          anchor_attempts?: number
          anchor_last_attempt_at?: string | null
          anchor_last_error?: string | null
          anchor_proof_id?: string | null
          anchored_at?: string | null
          approved_at?: string | null
          approved_by?: string | null
          attendance_hash?: string | null
          checked_in_at?: string | null
          event_id?: string
          guest_email?: string | null
          guest_name?: string | null
          holder_id?: string
          id?: string
          issued_at?: string
          metadata?: NonNullable<Json>
          payment_reference?: string | null
          purchase_currency?: Database["public"]["Enums"]["event_purchase_currency"]
          qr_token?: string
          requested_at?: string | null
          solana_signature?: string | null
          status?: Database["public"]["Enums"]["event_ticket_status"]
          tier_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_tickets_anchor_proof_id_fkey"
            columns: ["anchor_proof_id"]
            isOneToOne: false
            referencedRelation: "contribution_proofs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_tickets_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_tickets_tier_id_fkey"
            columns: ["tier_id"]
            isOneToOne: false
            referencedRelation: "event_ticket_tiers"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          anchored_at: string | null
          capacity: number | null
          category: string
          country_code: string | null
          cover_url: string | null
          cover_url_poster: string | null
          created_at: string
          currency_code: string
          description: string | null
          ends_at: string
          external_source: string | null
          external_synced_at: string | null
          external_uid: string | null
          external_url: string | null
          host_id: string
          id: string
          is_online: boolean
          manifest_hash: string | null
          manifest_json: Json | null
          online_url: string | null
          slug: string | null
          solana_signature: string | null
          space_id: string | null
          starts_at: string
          status: Database["public"]["Enums"]["event_status"]
          ticket_currency_modes: string[]
          title: string
          updated_at: string
          venue_address: string | null
          venue_name: string | null
        }
        ComputedFields: never
        Insert: {
          anchored_at?: string | null
          capacity?: number | null
          category?: string
          country_code?: string | null
          cover_url?: string | null
          cover_url_poster?: string | null
          created_at?: string
          currency_code?: string
          description?: string | null
          ends_at: string
          external_source?: string | null
          external_synced_at?: string | null
          external_uid?: string | null
          external_url?: string | null
          host_id: string
          id?: string
          is_online?: boolean
          manifest_hash?: string | null
          manifest_json?: Json | null
          online_url?: string | null
          slug?: string | null
          solana_signature?: string | null
          space_id?: string | null
          starts_at: string
          status?: Database["public"]["Enums"]["event_status"]
          ticket_currency_modes?: string[]
          title: string
          updated_at?: string
          venue_address?: string | null
          venue_name?: string | null
        }
        Update: {
          anchored_at?: string | null
          capacity?: number | null
          category?: string
          country_code?: string | null
          cover_url?: string | null
          cover_url_poster?: string | null
          created_at?: string
          currency_code?: string
          description?: string | null
          ends_at?: string
          external_source?: string | null
          external_synced_at?: string | null
          external_uid?: string | null
          external_url?: string | null
          host_id?: string
          id?: string
          is_online?: boolean
          manifest_hash?: string | null
          manifest_json?: Json | null
          online_url?: string | null
          slug?: string | null
          solana_signature?: string | null
          space_id?: string | null
          starts_at?: string
          status?: Database["public"]["Enums"]["event_status"]
          ticket_currency_modes?: string[]
          title?: string
          updated_at?: string
          venue_address?: string | null
          venue_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "events_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "studios"
            referencedColumns: ["id"]
          },
        ]
      }
      featured_boost_purchases: {
        Row: {
          created_at: string
          credits_spent: number
          duration_hours: number
          expires_at: string
          id: string
          sku: string
          starts_at: string
          tier: string
          usd_equivalent: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          credits_spent: number
          duration_hours: number
          expires_at: string
          id?: string
          sku: string
          starts_at?: string
          tier: string
          usd_equivalent: number
          user_id: string
        }
        Update: {
          created_at?: string
          credits_spent?: number
          duration_hours?: number
          expires_at?: string
          id?: string
          sku?: string
          starts_at?: string
          tier?: string
          usd_equivalent?: number
          user_id?: string
        }
        Relationships: []
      }
      flow_comments: {
        Row: {
          body: string
          created_at: string
          flow_item_id: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          flow_item_id: string
          id?: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          flow_item_id?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "flow_comments_flow_item_id_fkey"
            columns: ["flow_item_id"]
            isOneToOne: false
            referencedRelation: "flow_items"
            referencedColumns: ["id"]
          },
        ]
      }
      flow_interactions: {
        Row: {
          action: string
          created_at: string
          flow_item_id: string
          id: string
          smartboard_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          flow_item_id: string
          id?: string
          smartboard_id?: string | null
          user_id: string
        }
        Update: {
          action?: string
          created_at?: string
          flow_item_id?: string
          id?: string
          smartboard_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "flow_interactions_flow_item_id_fkey"
            columns: ["flow_item_id"]
            isOneToOne: false
            referencedRelation: "flow_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "flow_interactions_smartboard_id_fkey"
            columns: ["smartboard_id"]
            isOneToOne: false
            referencedRelation: "smartboards"
            referencedColumns: ["id"]
          },
        ]
      }
      flow_items: {
        Row: {
          anchored_at: string | null
          archived_at: string | null
          category: string
          content_hash: string | null
          content_type: string
          created_at: string
          creator_name: string | null
          description: string | null
          file_url: string | null
          id: string
          link_url: string | null
          solana_signature: string | null
          tags: string[] | null
          title: string
          user_id: string
          verification_status: string
          work_id: string | null
        }
        ComputedFields: never
        Insert: {
          anchored_at?: string | null
          archived_at?: string | null
          category?: string
          content_hash?: string | null
          content_type?: string
          created_at?: string
          creator_name?: string | null
          description?: string | null
          file_url?: string | null
          id?: string
          link_url?: string | null
          solana_signature?: string | null
          tags?: string[] | null
          title: string
          user_id: string
          verification_status?: string
          work_id?: string | null
        }
        Update: {
          anchored_at?: string | null
          archived_at?: string | null
          category?: string
          content_hash?: string | null
          content_type?: string
          created_at?: string
          creator_name?: string | null
          description?: string | null
          file_url?: string | null
          id?: string
          link_url?: string | null
          solana_signature?: string | null
          tags?: string[] | null
          title?: string
          user_id?: string
          verification_status?: string
          work_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "flow_items_work_id_fkey"
            columns: ["work_id"]
            isOneToOne: false
            referencedRelation: "works"
            referencedColumns: ["id"]
          },
        ]
      }
      flow_reposts: {
        Row: {
          created_at: string
          flow_item_id: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          flow_item_id: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          flow_item_id?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "flow_reposts_flow_item_id_fkey"
            columns: ["flow_item_id"]
            isOneToOne: false
            referencedRelation: "flow_items"
            referencedColumns: ["id"]
          },
        ]
      }
      follows: {
        Row: {
          created_at: string
          follower_id: string
          following_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          follower_id: string
          following_id: string
        }
        Update: {
          created_at?: string
          follower_id?: string
          following_id?: string
        }
        Relationships: []
      }
      handoff_uses: {
        Row: {
          handoff_id: string
          pitch_id: string | null
          rhozeos_user_id: string | null
          used_at: string
        }
        ComputedFields: never
        Insert: {
          handoff_id: string
          pitch_id?: string | null
          rhozeos_user_id?: string | null
          used_at?: string
        }
        Update: {
          handoff_id?: string
          pitch_id?: string | null
          rhozeos_user_id?: string | null
          used_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "handoff_uses_pitch_id_fkey"
            columns: ["pitch_id"]
            isOneToOne: false
            referencedRelation: "pitches"
            referencedColumns: ["id"]
          },
        ]
      }
      host_payout_requests: {
        Row: {
          admin_note: string | null
          amount: number
          created_at: string
          currency_code: string
          host_id: string
          id: string
          paid_at: string | null
          payout_details: Json | null
          payout_method: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_note?: string | null
          amount: number
          created_at?: string
          currency_code?: string
          host_id: string
          id?: string
          paid_at?: string | null
          payout_details?: Json | null
          payout_method: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          admin_note?: string | null
          amount?: number
          created_at?: string
          currency_code?: string
          host_id?: string
          id?: string
          paid_at?: string | null
          payout_details?: Json | null
          payout_method?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      investor_interest: {
        Row: {
          accredited: string
          amount_range: string
          created_at: string
          email: string
          id: string
          name: string
          note: string
          pitch_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accredited: string
          amount_range: string
          created_at?: string
          email: string
          id?: string
          name: string
          note?: string
          pitch_id: string
          user_id: string
        }
        Update: {
          accredited?: string
          amount_range?: string
          created_at?: string
          email?: string
          id?: string
          name?: string
          note?: string
          pitch_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "investor_interest_pitch_id_fkey"
            columns: ["pitch_id"]
            isOneToOne: false
            referencedRelation: "pitches"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_inquiries: {
        Row: {
          created_at: string
          id: string
          listing_id: string
          message: string
          project_id: string | null
          receiver_id: string
          sender_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          listing_id: string
          message: string
          project_id?: string | null
          receiver_id: string
          sender_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          listing_id?: string
          message?: string
          project_id?: string | null
          receiver_id?: string
          sender_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "listing_inquiries_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "marketplace_listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "listing_inquiries_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_media: {
        Row: {
          created_at: string
          file_name: string
          file_type: string | null
          file_url: string
          id: string
          listing_id: string
          sort_order: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_name: string
          file_type?: string | null
          file_url: string
          id?: string
          listing_id: string
          sort_order?: number | null
          user_id: string
        }
        Update: {
          created_at?: string
          file_name?: string
          file_type?: string | null
          file_url?: string
          id?: string
          listing_id?: string
          sort_order?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "listing_media_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "marketplace_listings"
            referencedColumns: ["id"]
          },
        ]
      }
      marketplace_listings: {
        Row: {
          category: string
          contact_info: string | null
          cover_url: string | null
          created_at: string
          credits_price: number | null
          currency: string
          delivery_days: number | null
          description: string | null
          id: string
          image_url: string | null
          is_active: boolean
          listing_type: string
          price: number | null
          revisions: number | null
          shipping_info: string | null
          tags: string[] | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          contact_info?: string | null
          cover_url?: string | null
          created_at?: string
          credits_price?: number | null
          currency?: string
          delivery_days?: number | null
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          listing_type?: string
          price?: number | null
          revisions?: number | null
          shipping_info?: string | null
          tags?: string[] | null
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          category?: string
          contact_info?: string | null
          cover_url?: string | null
          created_at?: string
          credits_price?: number | null
          currency?: string
          delivery_days?: number | null
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          listing_type?: string
          price?: number | null
          revisions?: number | null
          shipping_info?: string | null
          tags?: string[] | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      messages: {
        Row: {
          content: string
          created_at: string
          id: string
          read: boolean | null
          receiver_id: string
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          read?: boolean | null
          receiver_id: string
          sender_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          read?: boolean | null
          receiver_id?: string
          sender_id?: string
        }
        Relationships: []
      }
      moodboard_items: {
        Row: {
          created_at: string
          file_name: string | null
          file_type: string | null
          file_url: string | null
          id: string
          kind: string
          link_url: string | null
          note: string | null
          position: number
          project_id: string
          title: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_name?: string | null
          file_type?: string | null
          file_url?: string | null
          id?: string
          kind?: string
          link_url?: string | null
          note?: string | null
          position?: number
          project_id: string
          title?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          file_name?: string | null
          file_type?: string | null
          file_url?: string | null
          id?: string
          kind?: string
          link_url?: string | null
          note?: string | null
          position?: number
          project_id?: string
          title?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "moodboard_items_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          link: string | null
          read: boolean
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          link?: string | null
          read?: boolean
          title: string
          type?: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          link?: string | null
          read?: boolean
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      payout_lines: {
        Row: {
          destination: string | null
          id: string
          lamports: number
          member_id: string
          percent: number
          run_id: string
        }
        ComputedFields: never
        Insert: {
          destination?: string | null
          id?: string
          lamports: number
          member_id: string
          percent: number
          run_id: string
        }
        Update: {
          destination?: string | null
          id?: string
          lamports?: number
          member_id?: string
          percent?: number
          run_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payout_lines_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "project_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payout_lines_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "project_roster_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payout_lines_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "payout_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      payout_runs: {
        Row: {
          created_at: string
          created_by: string
          distributable_lamports: number
          dry_run: boolean
          fee_bps: number
          fee_lamports: number
          id: string
          network: string
          pool_lamports: number
          project_id: string
          status: string
          treasury: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          distributable_lamports: number
          dry_run?: boolean
          fee_bps: number
          fee_lamports: number
          id?: string
          network?: string
          pool_lamports: number
          project_id: string
          status?: string
          treasury: string
        }
        Update: {
          created_at?: string
          created_by?: string
          distributable_lamports?: number
          dry_run?: boolean
          fee_bps?: number
          fee_lamports?: number
          id?: string
          network?: string
          pool_lamports?: number
          project_id?: string
          status?: string
          treasury?: string
        }
        Relationships: [
          {
            foreignKeyName: "payout_runs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      pending_rewards: {
        Row: {
          action_type: string
          amount: number
          created_at: string
          description: string | null
          id: string
          reference_id: string | null
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action_type: string
          amount?: number
          created_at?: string
          description?: string | null
          id?: string
          reference_id?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          user_id: string
        }
        Update: {
          action_type?: string
          amount?: number
          created_at?: string
          description?: string | null
          id?: string
          reference_id?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      pitch_edit_grants: {
        Row: {
          created_at: string
          granted_by: string
          pitch_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          granted_by?: string
          pitch_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          granted_by?: string
          pitch_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pitch_edit_grants_pitch_id_fkey"
            columns: ["pitch_id"]
            isOneToOne: false
            referencedRelation: "pitches"
            referencedColumns: ["id"]
          },
        ]
      }
      pitch_follows: {
        Row: {
          created_at: string
          pitch_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          pitch_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          pitch_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pitch_follows_pitch_id_fkey"
            columns: ["pitch_id"]
            isOneToOne: false
            referencedRelation: "pitches"
            referencedColumns: ["id"]
          },
        ]
      }
      pitch_import_files: {
        Row: {
          created_at: string
          id: string
          is_public: boolean
          kind: string | null
          name: string
          pitch_id: string
          size_bytes: number | null
          source_id: string | null
          status: string
          storage_path: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_public?: boolean
          kind?: string | null
          name: string
          pitch_id: string
          size_bytes?: number | null
          source_id?: string | null
          status?: string
          storage_path?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_public?: boolean
          kind?: string | null
          name?: string
          pitch_id?: string
          size_bytes?: number | null
          source_id?: string | null
          status?: string
          storage_path?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pitch_import_files_pitch_id_fkey"
            columns: ["pitch_id"]
            isOneToOne: false
            referencedRelation: "pitches"
            referencedColumns: ["id"]
          },
        ]
      }
      pitch_investments: {
        Row: {
          acknowledgement_version: string
          amount_cad: number | null
          cap_cad: number | null
          discount_percent: number | null
          eligibility: string
          id: string
          instrument: string
          path: string
          pitch_id: string
          signature_name: string
          signed_at: string
          signer_email: string
          signer_name: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          acknowledgement_version: string
          amount_cad?: number | null
          cap_cad?: number | null
          discount_percent?: number | null
          eligibility: string
          id?: string
          instrument: string
          path: string
          pitch_id: string
          signature_name: string
          signed_at?: string
          signer_email: string
          signer_name: string
          status?: string
          user_id: string
        }
        Update: {
          acknowledgement_version?: string
          amount_cad?: number | null
          cap_cad?: number | null
          discount_percent?: number | null
          eligibility?: string
          id?: string
          instrument?: string
          path?: string
          pitch_id?: string
          signature_name?: string
          signed_at?: string
          signer_email?: string
          signer_name?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pitch_investments_pitch_id_fkey"
            columns: ["pitch_id"]
            isOneToOne: false
            referencedRelation: "pitches"
            referencedColumns: ["id"]
          },
        ]
      }
      pitch_likes: {
        Row: {
          created_at: string
          pitch_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          pitch_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          pitch_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pitch_likes_pitch_id_fkey"
            columns: ["pitch_id"]
            isOneToOne: false
            referencedRelation: "pitches"
            referencedColumns: ["id"]
          },
        ]
      }
      pitch_media: {
        Row: {
          caption: string
          created_at: string
          id: string
          kind: string
          pitch_id: string
          sort: number
          url: string
        }
        ComputedFields: never
        Insert: {
          caption?: string
          created_at?: string
          id?: string
          kind?: string
          pitch_id: string
          sort?: number
          url: string
        }
        Update: {
          caption?: string
          created_at?: string
          id?: string
          kind?: string
          pitch_id?: string
          sort?: number
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "pitch_media_pitch_id_fkey"
            columns: ["pitch_id"]
            isOneToOne: false
            referencedRelation: "pitches"
            referencedColumns: ["id"]
          },
        ]
      }
      pitch_members: {
        Row: {
          created_at: string
          display_name: string
          email: string | null
          id: string
          pitch_id: string
          role: string
          split_percent: number
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name: string
          email?: string | null
          id?: string
          pitch_id: string
          role: string
          split_percent?: number
          user_id?: string | null
        }
        Update: {
          created_at?: string
          display_name?: string
          email?: string | null
          id?: string
          pitch_id?: string
          role?: string
          split_percent?: number
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pitch_members_pitch_id_fkey"
            columns: ["pitch_id"]
            isOneToOne: false
            referencedRelation: "pitches"
            referencedColumns: ["id"]
          },
        ]
      }
      pitch_milestones: {
        Row: {
          amount_cad: number | null
          created_at: string
          deliverable: string | null
          id: string
          percent_of_goal: number | null
          phase: string
          pitch_id: string
          sort_order: number
          status: string
          target_date: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          amount_cad?: number | null
          created_at?: string
          deliverable?: string | null
          id?: string
          percent_of_goal?: number | null
          phase: string
          pitch_id: string
          sort_order?: number
          status?: string
          target_date?: string | null
          title: string
        }
        Update: {
          amount_cad?: number | null
          created_at?: string
          deliverable?: string | null
          id?: string
          percent_of_goal?: number | null
          phase?: string
          pitch_id?: string
          sort_order?: number
          status?: string
          target_date?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "pitch_milestones_pitch_id_fkey"
            columns: ["pitch_id"]
            isOneToOne: false
            referencedRelation: "pitches"
            referencedColumns: ["id"]
          },
        ]
      }
      pitch_questions: {
        Row: {
          answer: string | null
          asker_email: string
          created_at: string
          door: string
          id: string
          pitch_id: string
          published: boolean
          question: string
        }
        ComputedFields: never
        Insert: {
          answer?: string | null
          asker_email: string
          created_at?: string
          door?: string
          id?: string
          pitch_id: string
          published?: boolean
          question: string
        }
        Update: {
          answer?: string | null
          asker_email?: string
          created_at?: string
          door?: string
          id?: string
          pitch_id?: string
          published?: boolean
          question?: string
        }
        Relationships: []
      }
      pitch_smartboards: {
        Row: {
          created_at: string
          linked_by: string
          pitch_id: string
          smartboard_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          linked_by: string
          pitch_id: string
          smartboard_id: string
        }
        Update: {
          created_at?: string
          linked_by?: string
          pitch_id?: string
          smartboard_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pitch_smartboards_pitch_id_fkey"
            columns: ["pitch_id"]
            isOneToOne: false
            referencedRelation: "pitches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pitch_smartboards_smartboard_id_fkey"
            columns: ["smartboard_id"]
            isOneToOne: false
            referencedRelation: "smartboards"
            referencedColumns: ["id"]
          },
        ]
      }
      pitch_updates: {
        Row: {
          audience: string
          body: string
          created_at: string
          creator_id: string
          id: string
          pitch_id: string
        }
        ComputedFields: never
        Insert: {
          audience?: string
          body: string
          created_at?: string
          creator_id: string
          id?: string
          pitch_id: string
        }
        Update: {
          audience?: string
          body?: string
          created_at?: string
          creator_id?: string
          id?: string
          pitch_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pitch_updates_pitch_id_fkey"
            columns: ["pitch_id"]
            isOneToOne: false
            referencedRelation: "pitches"
            referencedColumns: ["id"]
          },
        ]
      }
      pitches: {
        Row: {
          contribution: string | null
          cover: string | null
          created_at: string
          creator_id: string
          cultural_context: string | null
          deadline: string
          goal_cad: number | null
          id: string
          imported_from: string | null
          imported_summary_hash: string | null
          investor_interest: boolean
          is_demo: boolean
          published_at: string | null
          raise_config: NonNullable<Json>
          rewards: NonNullable<Json>
          rhozeland_handoff_id: string | null
          rhozeland_seller: boolean
          slug: string
          status: string
          story: string | null
          summary: string
          title: string
          token_mint: string | null
          tokenize_interest: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contribution?: string | null
          cover?: string | null
          created_at?: string
          creator_id: string
          cultural_context?: string | null
          deadline: string
          goal_cad?: number | null
          id?: string
          imported_from?: string | null
          imported_summary_hash?: string | null
          investor_interest?: boolean
          is_demo?: boolean
          published_at?: string | null
          raise_config?: NonNullable<Json>
          rewards?: NonNullable<Json>
          rhozeland_handoff_id?: string | null
          rhozeland_seller?: boolean
          slug: string
          status?: string
          story?: string | null
          summary?: string
          title: string
          token_mint?: string | null
          tokenize_interest?: boolean
          updated_at?: string
        }
        Update: {
          contribution?: string | null
          cover?: string | null
          created_at?: string
          creator_id?: string
          cultural_context?: string | null
          deadline?: string
          goal_cad?: number | null
          id?: string
          imported_from?: string | null
          imported_summary_hash?: string | null
          investor_interest?: boolean
          is_demo?: boolean
          published_at?: string | null
          raise_config?: NonNullable<Json>
          rewards?: NonNullable<Json>
          rhozeland_handoff_id?: string | null
          rhozeland_seller?: boolean
          slug?: string
          status?: string
          story?: string | null
          summary?: string
          title?: string
          token_mint?: string | null
          tokenize_interest?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      platform_fee_tiers: {
        Row: {
          fee_bps: number
          label: string
          min_balance: number
          sort_order: number
          tier_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          fee_bps: number
          label: string
          min_balance: number
          sort_order: number
          tier_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          fee_bps?: number
          label?: string
          min_balance?: number
          sort_order?: number
          tier_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      platform_fee_tiers_audit: {
        Row: {
          changed_at: string
          changed_by: string
          id: string
          payload: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          changed_by: string
          id?: string
          payload: NonNullable<Json>
        }
        Update: {
          changed_at?: string
          changed_by?: string
          id?: string
          payload?: NonNullable<Json>
        }
        Relationships: []
      }
      pledges: {
        Row: {
          agreement_accepted_at: string
          agreement_version: string
          amount_cad: number
          backer_id: string
          cad_sol_rate: number | null
          charged_cad: number | null
          cluster: string | null
          created_at: string
          id: string
          payer_wallet: string | null
          pitch_id: string
          points_applied: number
          rate_at: string | null
          reward_tier: string | null
          square_checkout_id: string | null
          square_order_id: string | null
          square_payment_id: string | null
          status: string
          tx_signature: string | null
          usdc_received: number | null
        }
        ComputedFields: never
        Insert: {
          agreement_accepted_at: string
          agreement_version: string
          amount_cad: number
          backer_id: string
          cad_sol_rate?: number | null
          charged_cad?: number | null
          cluster?: string | null
          created_at?: string
          id?: string
          payer_wallet?: string | null
          pitch_id: string
          points_applied?: number
          rate_at?: string | null
          reward_tier?: string | null
          square_checkout_id?: string | null
          square_order_id?: string | null
          square_payment_id?: string | null
          status?: string
          tx_signature?: string | null
          usdc_received?: number | null
        }
        Update: {
          agreement_accepted_at?: string
          agreement_version?: string
          amount_cad?: number
          backer_id?: string
          cad_sol_rate?: number | null
          charged_cad?: number | null
          cluster?: string | null
          created_at?: string
          id?: string
          payer_wallet?: string | null
          pitch_id?: string
          points_applied?: number
          rate_at?: string | null
          reward_tier?: string | null
          square_checkout_id?: string | null
          square_order_id?: string | null
          square_payment_id?: string | null
          status?: string
          tx_signature?: string | null
          usdc_received?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "pledges_agreement_version_fkey"
            columns: ["agreement_version"]
            isOneToOne: false
            referencedRelation: "agreement_versions"
            referencedColumns: ["version"]
          },
          {
            foreignKeyName: "pledges_pitch_id_fkey"
            columns: ["pitch_id"]
            isOneToOne: false
            referencedRelation: "pitches"
            referencedColumns: ["id"]
          },
        ]
      }
      prediction_markets: {
        Row: {
          closes_at: string
          created_at: string
          created_by: string
          creator_id: string
          creator_optout: boolean
          description: string | null
          id: string
          no_pool: number
          outcome: boolean | null
          question: string
          resolved_at: string | null
          resolved_by: string | null
          resolves_at: string
          status: string
          subject_id: string | null
          subject_type: string
          target_metric: string | null
          target_value: number | null
          updated_at: string
          yes_pool: number
        }
        ComputedFields: never
        Insert: {
          closes_at: string
          created_at?: string
          created_by: string
          creator_id: string
          creator_optout?: boolean
          description?: string | null
          id?: string
          no_pool?: number
          outcome?: boolean | null
          question: string
          resolved_at?: string | null
          resolved_by?: string | null
          resolves_at: string
          status?: string
          subject_id?: string | null
          subject_type: string
          target_metric?: string | null
          target_value?: number | null
          updated_at?: string
          yes_pool?: number
        }
        Update: {
          closes_at?: string
          created_at?: string
          created_by?: string
          creator_id?: string
          creator_optout?: boolean
          description?: string | null
          id?: string
          no_pool?: number
          outcome?: boolean | null
          question?: string
          resolved_at?: string | null
          resolved_by?: string | null
          resolves_at?: string
          status?: string
          subject_id?: string | null
          subject_type?: string
          target_metric?: string | null
          target_value?: number | null
          updated_at?: string
          yes_pool?: number
        }
        Relationships: []
      }
      prediction_positions: {
        Row: {
          created_at: string
          id: string
          market_id: string
          payout: number | null
          side: boolean
          stake: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          market_id: string
          payout?: number | null
          side: boolean
          stake: number
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          market_id?: string
          payout?: number | null
          side?: boolean
          stake?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "prediction_positions_market_id_fkey"
            columns: ["market_id"]
            isOneToOne: false
            referencedRelation: "prediction_markets"
            referencedColumns: ["id"]
          },
        ]
      }
      price_cache: {
        Row: {
          cache_key: string
          expires_at: string
          fetched_at: string
          payload: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          cache_key: string
          expires_at: string
          fetched_at?: string
          payload: NonNullable<Json>
        }
        Update: {
          cache_key?: string
          expires_at?: string
          fetched_at?: string
          payload?: NonNullable<Json>
        }
        Relationships: []
      }
      profiles: {
        Row: {
          ar_splitter_address: string | null
          ar_splitter_share_bps: number | null
          archetype: string | null
          archetypes: string[]
          available: boolean | null
          avatar_url: string | null
          ban_reason: string | null
          ban_status: string
          bandcamp_url: string | null
          banned_at: string | null
          banner_gradient: string | null
          banner_url: string | null
          bio: string | null
          created_at: string
          creator_roles: string[]
          dashboard_layout: Json | null
          display_name: string | null
          dm_subscribers_only: boolean
          dock_config: Json | null
          email_notif_inquiries: boolean | null
          email_notif_messages: boolean | null
          email_notif_purchases: boolean | null
          email_notif_reviews: boolean | null
          featured_pin_until: string | null
          featured_tier: string | null
          flow_feed_scope: string | null
          flow_preferred_categories: string[] | null
          headline: string | null
          ics_last_synced_at: string | null
          id: string
          instagram_url: string | null
          is_public: boolean | null
          location: string | null
          luma_ics_url: string | null
          luma_url: string | null
          mediums: string[] | null
          onboarding_completed_at: string | null
          origin: string
          portfolio_url: string | null
          primary_role: string | null
          profile_background: string | null
          profile_layout: Json | null
          region_code: string | null
          shipping_address_line1: string | null
          shipping_address_line2: string | null
          shipping_city: string | null
          shipping_country: string | null
          shipping_state: string | null
          shipping_zip: string | null
          show_flow_posts: boolean | null
          show_offerings: boolean | null
          show_public_boards: boolean | null
          show_seller_stats: boolean | null
          show_token_chip: boolean
          skills: string[] | null
          soundcloud_url: string | null
          spotify_url: string | null
          tiktok_url: string | null
          token_mint_address: string | null
          token_mint_address_pending: string | null
          token_review_note: string | null
          token_reviewed_at: string | null
          token_submission_status: string
          token_submitted_at: string | null
          token_ticker: string | null
          token_ticker_pending: string | null
          twitter_url: string | null
          upcoming_links: NonNullable<Json>
          updated_at: string
          user_id: string
          user_type: string | null
          username: string | null
          verification_status: string
          verified_at: string | null
          verified_pro_at: string | null
          wallet_address: string | null
          wallet_locked: boolean
          youtube_url: string | null
        }
        ComputedFields: never
        Insert: {
          ar_splitter_address?: string | null
          ar_splitter_share_bps?: number | null
          archetype?: string | null
          archetypes?: string[]
          available?: boolean | null
          avatar_url?: string | null
          ban_reason?: string | null
          ban_status?: string
          bandcamp_url?: string | null
          banned_at?: string | null
          banner_gradient?: string | null
          banner_url?: string | null
          bio?: string | null
          created_at?: string
          creator_roles?: string[]
          dashboard_layout?: Json | null
          display_name?: string | null
          dm_subscribers_only?: boolean
          dock_config?: Json | null
          email_notif_inquiries?: boolean | null
          email_notif_messages?: boolean | null
          email_notif_purchases?: boolean | null
          email_notif_reviews?: boolean | null
          featured_pin_until?: string | null
          featured_tier?: string | null
          flow_feed_scope?: string | null
          flow_preferred_categories?: string[] | null
          headline?: string | null
          ics_last_synced_at?: string | null
          id?: string
          instagram_url?: string | null
          is_public?: boolean | null
          location?: string | null
          luma_ics_url?: string | null
          luma_url?: string | null
          mediums?: string[] | null
          onboarding_completed_at?: string | null
          origin?: string
          portfolio_url?: string | null
          primary_role?: string | null
          profile_background?: string | null
          profile_layout?: Json | null
          region_code?: string | null
          shipping_address_line1?: string | null
          shipping_address_line2?: string | null
          shipping_city?: string | null
          shipping_country?: string | null
          shipping_state?: string | null
          shipping_zip?: string | null
          show_flow_posts?: boolean | null
          show_offerings?: boolean | null
          show_public_boards?: boolean | null
          show_seller_stats?: boolean | null
          show_token_chip?: boolean
          skills?: string[] | null
          soundcloud_url?: string | null
          spotify_url?: string | null
          tiktok_url?: string | null
          token_mint_address?: string | null
          token_mint_address_pending?: string | null
          token_review_note?: string | null
          token_reviewed_at?: string | null
          token_submission_status?: string
          token_submitted_at?: string | null
          token_ticker?: string | null
          token_ticker_pending?: string | null
          twitter_url?: string | null
          upcoming_links?: NonNullable<Json>
          updated_at?: string
          user_id: string
          user_type?: string | null
          username?: string | null
          verification_status?: string
          verified_at?: string | null
          verified_pro_at?: string | null
          wallet_address?: string | null
          wallet_locked?: boolean
          youtube_url?: string | null
        }
        Update: {
          ar_splitter_address?: string | null
          ar_splitter_share_bps?: number | null
          archetype?: string | null
          archetypes?: string[]
          available?: boolean | null
          avatar_url?: string | null
          ban_reason?: string | null
          ban_status?: string
          bandcamp_url?: string | null
          banned_at?: string | null
          banner_gradient?: string | null
          banner_url?: string | null
          bio?: string | null
          created_at?: string
          creator_roles?: string[]
          dashboard_layout?: Json | null
          display_name?: string | null
          dm_subscribers_only?: boolean
          dock_config?: Json | null
          email_notif_inquiries?: boolean | null
          email_notif_messages?: boolean | null
          email_notif_purchases?: boolean | null
          email_notif_reviews?: boolean | null
          featured_pin_until?: string | null
          featured_tier?: string | null
          flow_feed_scope?: string | null
          flow_preferred_categories?: string[] | null
          headline?: string | null
          ics_last_synced_at?: string | null
          id?: string
          instagram_url?: string | null
          is_public?: boolean | null
          location?: string | null
          luma_ics_url?: string | null
          luma_url?: string | null
          mediums?: string[] | null
          onboarding_completed_at?: string | null
          origin?: string
          portfolio_url?: string | null
          primary_role?: string | null
          profile_background?: string | null
          profile_layout?: Json | null
          region_code?: string | null
          shipping_address_line1?: string | null
          shipping_address_line2?: string | null
          shipping_city?: string | null
          shipping_country?: string | null
          shipping_state?: string | null
          shipping_zip?: string | null
          show_flow_posts?: boolean | null
          show_offerings?: boolean | null
          show_public_boards?: boolean | null
          show_seller_stats?: boolean | null
          show_token_chip?: boolean
          skills?: string[] | null
          soundcloud_url?: string | null
          spotify_url?: string | null
          tiktok_url?: string | null
          token_mint_address?: string | null
          token_mint_address_pending?: string | null
          token_review_note?: string | null
          token_reviewed_at?: string | null
          token_submission_status?: string
          token_submitted_at?: string | null
          token_ticker?: string | null
          token_ticker_pending?: string | null
          twitter_url?: string | null
          upcoming_links?: NonNullable<Json>
          updated_at?: string
          user_id?: string
          user_type?: string | null
          username?: string | null
          verification_status?: string
          verified_at?: string | null
          verified_pro_at?: string | null
          wallet_address?: string | null
          wallet_locked?: boolean
          youtube_url?: string | null
        }
        Relationships: []
      }
      project_approvals: {
        Row: {
          created_at: string
          goal_id: string | null
          id: string
          printed_name: string
          project_id: string
          role: string
          scope_accepted_at: string | null
          signed_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          goal_id?: string | null
          id?: string
          printed_name: string
          project_id: string
          role?: string
          scope_accepted_at?: string | null
          signed_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          goal_id?: string | null
          id?: string
          printed_name?: string
          project_id?: string
          role?: string
          scope_accepted_at?: string | null
          signed_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_approvals_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "project_goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_approvals_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_board_elements: {
        Row: {
          color: string | null
          created_at: string
          created_by: string
          height: number
          id: string
          kind: string
          payload: NonNullable<Json>
          project_id: string
          rotation: number
          updated_at: string
          width: number
          x: number
          y: number
          z: number
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string
          created_by: string
          height?: number
          id?: string
          kind: string
          payload?: NonNullable<Json>
          project_id: string
          rotation?: number
          updated_at?: string
          width?: number
          x?: number
          y?: number
          z?: number
        }
        Update: {
          color?: string | null
          created_at?: string
          created_by?: string
          height?: number
          id?: string
          kind?: string
          payload?: NonNullable<Json>
          project_id?: string
          rotation?: number
          updated_at?: string
          width?: number
          x?: number
          y?: number
          z?: number
        }
        Relationships: [
          {
            foreignKeyName: "project_board_elements_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_cheers: {
        Row: {
          created_at: string
          id: string
          project_id: string
          shared_to_profile: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          project_id: string
          shared_to_profile?: boolean
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          project_id?: string
          shared_to_profile?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_cheers_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_coins: {
        Row: {
          created_at: string
          enabled: boolean
          id: string
          mint: string
          network: string
          project_id: string
          supply: number | null
          symbol: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enabled?: boolean
          id?: string
          mint: string
          network?: string
          project_id: string
          supply?: number | null
          symbol: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          id?: string
          mint?: string
          network?: string
          project_id?: string
          supply?: number | null
          symbol?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_coins_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: true
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_collab_splits: {
        Row: {
          created_at: string
          id: string
          member_id: string
          percent: number
          project_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          member_id: string
          percent: number
          project_id: string
        }
        Update: {
          created_at?: string
          id?: string
          member_id?: string
          percent?: number
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_collab_splits_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "project_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_collab_splits_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "project_roster_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_collab_splits_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_collaborators: {
        Row: {
          can_edit: boolean
          created_at: string
          id: string
          invited_by: string
          project_id: string
          project_role: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          can_edit?: boolean
          created_at?: string
          id?: string
          invited_by: string
          project_id: string
          project_role?: string
          role?: string
          user_id: string
        }
        Update: {
          can_edit?: boolean
          created_at?: string
          id?: string
          invited_by?: string
          project_id?: string
          project_role?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_collaborators_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_comments: {
        Row: {
          body: string
          created_at: string
          id: string
          project_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          project_id: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          project_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_comments_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_contracts: {
        Row: {
          auto_release_days: number
          client_id: string
          created_at: string
          escrowed_credits: number
          id: string
          listing_id: string | null
          notes: string | null
          project_id: string
          released_credits: number
          specialist_id: string
          status: string
          total_credits: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auto_release_days?: number
          client_id: string
          created_at?: string
          escrowed_credits?: number
          id?: string
          listing_id?: string | null
          notes?: string | null
          project_id: string
          released_credits?: number
          specialist_id: string
          status?: string
          total_credits?: number
          updated_at?: string
        }
        Update: {
          auto_release_days?: number
          client_id?: string
          created_at?: string
          escrowed_credits?: number
          id?: string
          listing_id?: string | null
          notes?: string | null
          project_id?: string
          released_credits?: number
          specialist_id?: string
          status?: string
          total_credits?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_contracts_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "marketplace_listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_contracts_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: true
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_copilot_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          project_id: string
          proposed_changes: Json | null
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          project_id: string
          proposed_changes?: Json | null
          role: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          project_id?: string
          proposed_changes?: Json | null
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_copilot_messages_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_deliverables: {
        Row: {
          anchored_at: string | null
          bg_removed: boolean
          board_height: number | null
          board_rotation: number
          board_width: number | null
          board_x: number | null
          board_y: number | null
          board_z: number
          completed: boolean
          content_hash: string | null
          created_at: string
          file_name: string | null
          file_size: number | null
          file_uploaded_at: string | null
          file_url: string | null
          id: string
          mime_type: string | null
          project_id: string
          solana_signature: string | null
          sort_order: number
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          anchored_at?: string | null
          bg_removed?: boolean
          board_height?: number | null
          board_rotation?: number
          board_width?: number | null
          board_x?: number | null
          board_y?: number | null
          board_z?: number
          completed?: boolean
          content_hash?: string | null
          created_at?: string
          file_name?: string | null
          file_size?: number | null
          file_uploaded_at?: string | null
          file_url?: string | null
          id?: string
          mime_type?: string | null
          project_id: string
          solana_signature?: string | null
          sort_order?: number
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          anchored_at?: string | null
          bg_removed?: boolean
          board_height?: number | null
          board_rotation?: number
          board_width?: number | null
          board_x?: number | null
          board_y?: number | null
          board_z?: number
          completed?: boolean
          content_hash?: string | null
          created_at?: string
          file_name?: string | null
          file_size?: number | null
          file_uploaded_at?: string | null
          file_url?: string | null
          id?: string
          mime_type?: string | null
          project_id?: string
          solana_signature?: string | null
          sort_order?: number
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_deliverables_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_disputes: {
        Row: {
          contract_id: string
          created_at: string
          dispute_type: string
          filed_by: string
          id: string
          milestone_id: string | null
          project_id: string
          reason: string
          resolution_note: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contract_id: string
          created_at?: string
          dispute_type?: string
          filed_by: string
          id?: string
          milestone_id?: string | null
          project_id: string
          reason: string
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          contract_id?: string
          created_at?: string
          dispute_type?: string
          filed_by?: string
          id?: string
          milestone_id?: string | null
          project_id?: string
          reason?: string
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_disputes_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "project_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_disputes_milestone_id_fkey"
            columns: ["milestone_id"]
            isOneToOne: false
            referencedRelation: "project_milestones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_disputes_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_goals: {
        Row: {
          assignee_id: string | null
          budget_amount: number
          completed_at: string | null
          created_at: string
          description: string | null
          due_date: string | null
          id: string
          location: string | null
          parent_id: string | null
          priority: string
          progress: number
          project_id: string
          sort_order: number
          stage_date_end: string | null
          stage_date_start: string | null
          status: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assignee_id?: string | null
          budget_amount?: number
          completed_at?: string | null
          created_at?: string
          description?: string | null
          due_date?: string | null
          id?: string
          location?: string | null
          parent_id?: string | null
          priority?: string
          progress?: number
          project_id: string
          sort_order?: number
          stage_date_end?: string | null
          stage_date_start?: string | null
          status?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          assignee_id?: string | null
          budget_amount?: number
          completed_at?: string | null
          created_at?: string
          description?: string | null
          due_date?: string | null
          id?: string
          location?: string | null
          parent_id?: string | null
          priority?: string
          progress?: number
          project_id?: string
          sort_order?: number
          stage_date_end?: string | null
          stage_date_start?: string | null
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_goals_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "project_goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_goals_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_members: {
        Row: {
          created_at: string
          display_name: string
          handoff_id: string
          id: string
          project_id: string | null
          role: string
          suggested_split_percent: number | null
          wallet: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name: string
          handoff_id: string
          id?: string
          project_id?: string | null
          role: string
          suggested_split_percent?: number | null
          wallet?: string | null
        }
        Update: {
          created_at?: string
          display_name?: string
          handoff_id?: string
          id?: string
          project_id?: string | null
          role?: string
          suggested_split_percent?: number | null
          wallet?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_members_handoff_id_fkey"
            columns: ["handoff_id"]
            isOneToOne: false
            referencedRelation: "distribution_handoffs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_members_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_milestones: {
        Row: {
          approved_at: string | null
          auto_release_at: string | null
          contract_id: string
          created_at: string
          credit_amount: number
          description: string | null
          due_date: string | null
          id: string
          proposed_by: string
          sort_order: number
          status: string
          submitted_at: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          auto_release_at?: string | null
          contract_id: string
          created_at?: string
          credit_amount?: number
          description?: string | null
          due_date?: string | null
          id?: string
          proposed_by: string
          sort_order?: number
          status?: string
          submitted_at?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          auto_release_at?: string | null
          contract_id?: string
          created_at?: string
          credit_amount?: number
          description?: string | null
          due_date?: string | null
          id?: string
          proposed_by?: string
          sort_order?: number
          status?: string
          submitted_at?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_milestones_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "project_contracts"
            referencedColumns: ["id"]
          },
        ]
      }
      project_proposal_milestones: {
        Row: {
          created_at: string
          credit_amount: number
          description: string | null
          due_date: string | null
          id: string
          proposal_id: string
          proposed_by: string
          sort_order: number
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          credit_amount?: number
          description?: string | null
          due_date?: string | null
          id?: string
          proposal_id: string
          proposed_by: string
          sort_order?: number
          title: string
        }
        Update: {
          created_at?: string
          credit_amount?: number
          description?: string | null
          due_date?: string | null
          id?: string
          proposal_id?: string
          proposed_by?: string
          sort_order?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_proposal_milestones_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "project_proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      project_proposals: {
        Row: {
          anchored_at: string | null
          budget_credits: number
          client_id: string
          client_signature_hash: string | null
          client_signature_tx: string | null
          client_signed_at: string | null
          contract_id: string | null
          created_at: string
          created_by: string
          currency: string
          decline_reason: string | null
          id: string
          source_listing_id: string | null
          source_message_id: string | null
          specialist_id: string
          specialist_signature_hash: string | null
          specialist_signature_tx: string | null
          specialist_signed_at: string | null
          status: string
          summary: string | null
          terms_hash: string | null
          terms_text: string | null
          terms_version: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          anchored_at?: string | null
          budget_credits?: number
          client_id: string
          client_signature_hash?: string | null
          client_signature_tx?: string | null
          client_signed_at?: string | null
          contract_id?: string | null
          created_at?: string
          created_by: string
          currency?: string
          decline_reason?: string | null
          id?: string
          source_listing_id?: string | null
          source_message_id?: string | null
          specialist_id: string
          specialist_signature_hash?: string | null
          specialist_signature_tx?: string | null
          specialist_signed_at?: string | null
          status?: string
          summary?: string | null
          terms_hash?: string | null
          terms_text?: string | null
          terms_version?: string
          title: string
          updated_at?: string
        }
        Update: {
          anchored_at?: string | null
          budget_credits?: number
          client_id?: string
          client_signature_hash?: string | null
          client_signature_tx?: string | null
          client_signed_at?: string | null
          contract_id?: string | null
          created_at?: string
          created_by?: string
          currency?: string
          decline_reason?: string | null
          id?: string
          source_listing_id?: string | null
          source_message_id?: string | null
          specialist_id?: string
          specialist_signature_hash?: string | null
          specialist_signature_tx?: string | null
          specialist_signed_at?: string | null
          status?: string
          summary?: string | null
          terms_hash?: string | null
          terms_text?: string | null
          terms_version?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_proposals_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "project_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_proposals_source_listing_id_fkey"
            columns: ["source_listing_id"]
            isOneToOne: false
            referencedRelation: "marketplace_listings"
            referencedColumns: ["id"]
          },
        ]
      }
      project_smartboards: {
        Row: {
          created_at: string
          id: string
          linked_by: string
          project_id: string
          smartboard_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          linked_by: string
          project_id: string
          smartboard_id: string
        }
        Update: {
          created_at?: string
          id?: string
          linked_by?: string
          project_id?: string
          smartboard_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_smartboards_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_smartboards_smartboard_id_fkey"
            columns: ["smartboard_id"]
            isOneToOne: false
            referencedRelation: "smartboards"
            referencedColumns: ["id"]
          },
        ]
      }
      project_story_updates: {
        Row: {
          body: string | null
          created_at: string
          id: string
          image_url: string | null
          is_public: boolean
          phase: string | null
          project_id: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          image_url?: string | null
          is_public?: boolean
          phase?: string | null
          project_id: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          image_url?: string | null
          is_public?: boolean
          phase?: string | null
          project_id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_story_updates_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_team_splits: {
        Row: {
          created_at: string
          id: string
          pct: number
          project_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          pct?: number
          project_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          pct?: number
          project_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_team_splits_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          backer_tokenized: boolean
          backer_view_count: number
          categories: string[] | null
          cheer_count: number
          client_name: string | null
          collab_platform_fee_bps: number
          cover_color: string | null
          cover_image_url: string | null
          created_at: string
          curator_id: string | null
          currency: string
          description: string | null
          devnet_treasury: string | null
          featured_visual_external_url: string | null
          featured_visual_mime: string | null
          featured_visual_title: string | null
          featured_visual_url: string | null
          id: string
          intake_tier: Database["public"]["Enums"]["project_intake_tier"]
          is_estimate: boolean
          is_public: boolean
          linked_token_id: string | null
          linked_token_image_url: string | null
          linked_token_mint: string | null
          linked_token_name: string | null
          linked_token_ticker: string | null
          pitch_ask_cad: number | null
          pitch_media_url: string | null
          platform_fee_bps_override: number | null
          project_type: string | null
          public_slug: string | null
          runtime_notes: string | null
          scope_of_work: string | null
          status: string
          team_splits_locked_at: string | null
          title: string
          tokenize_ready: boolean
          total_budget: number
          updated_at: string
          user_id: string
          vision: string | null
        }
        ComputedFields: never
        Insert: {
          backer_tokenized?: boolean
          backer_view_count?: number
          categories?: string[] | null
          cheer_count?: number
          client_name?: string | null
          collab_platform_fee_bps?: number
          cover_color?: string | null
          cover_image_url?: string | null
          created_at?: string
          curator_id?: string | null
          currency?: string
          description?: string | null
          devnet_treasury?: string | null
          featured_visual_external_url?: string | null
          featured_visual_mime?: string | null
          featured_visual_title?: string | null
          featured_visual_url?: string | null
          id?: string
          intake_tier?: Database["public"]["Enums"]["project_intake_tier"]
          is_estimate?: boolean
          is_public?: boolean
          linked_token_id?: string | null
          linked_token_image_url?: string | null
          linked_token_mint?: string | null
          linked_token_name?: string | null
          linked_token_ticker?: string | null
          pitch_ask_cad?: number | null
          pitch_media_url?: string | null
          platform_fee_bps_override?: number | null
          project_type?: string | null
          public_slug?: string | null
          runtime_notes?: string | null
          scope_of_work?: string | null
          status?: string
          team_splits_locked_at?: string | null
          title: string
          tokenize_ready?: boolean
          total_budget?: number
          updated_at?: string
          user_id: string
          vision?: string | null
        }
        Update: {
          backer_tokenized?: boolean
          backer_view_count?: number
          categories?: string[] | null
          cheer_count?: number
          client_name?: string | null
          collab_platform_fee_bps?: number
          cover_color?: string | null
          cover_image_url?: string | null
          created_at?: string
          curator_id?: string | null
          currency?: string
          description?: string | null
          devnet_treasury?: string | null
          featured_visual_external_url?: string | null
          featured_visual_mime?: string | null
          featured_visual_title?: string | null
          featured_visual_url?: string | null
          id?: string
          intake_tier?: Database["public"]["Enums"]["project_intake_tier"]
          is_estimate?: boolean
          is_public?: boolean
          linked_token_id?: string | null
          linked_token_image_url?: string | null
          linked_token_mint?: string | null
          linked_token_name?: string | null
          linked_token_ticker?: string | null
          pitch_ask_cad?: number | null
          pitch_media_url?: string | null
          platform_fee_bps_override?: number | null
          project_type?: string | null
          public_slug?: string | null
          runtime_notes?: string | null
          scope_of_work?: string | null
          status?: string
          team_splits_locked_at?: string | null
          title?: string
          tokenize_ready?: boolean
          total_budget?: number
          updated_at?: string
          user_id?: string
          vision?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "projects_linked_token_id_fkey"
            columns: ["linked_token_id"]
            isOneToOne: false
            referencedRelation: "creator_tokens"
            referencedColumns: ["id"]
          },
        ]
      }
      purchases: {
        Row: {
          buyer_id: string
          created_at: string
          credits_paid: number
          id: string
          listing_id: string
          seller_id: string
        }
        ComputedFields: never
        Insert: {
          buyer_id: string
          created_at?: string
          credits_paid: number
          id?: string
          listing_id: string
          seller_id: string
        }
        Update: {
          buyer_id?: string
          created_at?: string
          credits_paid?: number
          id?: string
          listing_id?: string
          seller_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchases_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "marketplace_listings"
            referencedColumns: ["id"]
          },
        ]
      }
      referral_codes: {
        Row: {
          active: boolean
          code: string
          created_at: string
          max_uses: number | null
          note: string | null
          reward_rhoze: number
          updated_at: string
          used_count: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          code: string
          created_at?: string
          max_uses?: number | null
          note?: string | null
          reward_rhoze: number
          updated_at?: string
          used_count?: number
        }
        Update: {
          active?: boolean
          code?: string
          created_at?: string
          max_uses?: number | null
          note?: string | null
          reward_rhoze?: number
          updated_at?: string
          used_count?: number
        }
        Relationships: []
      }
      referral_redemptions: {
        Row: {
          code: string
          id: string
          redeemed_at: string
          reward_rhoze: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          id?: string
          redeemed_at?: string
          reward_rhoze: number
          user_id: string
        }
        Update: {
          code?: string
          id?: string
          redeemed_at?: string
          reward_rhoze?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "referral_redemptions_code_fkey"
            columns: ["code"]
            isOneToOne: false
            referencedRelation: "referral_codes"
            referencedColumns: ["code"]
          },
        ]
      }
      revenue_split_collaborators: {
        Row: {
          config_id: string
          created_at: string
          id: string
          pct: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          config_id: string
          created_at?: string
          id?: string
          pct: number
          user_id: string
        }
        Update: {
          config_id?: string
          created_at?: string
          id?: string
          pct?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "revenue_split_collaborators_config_id_fkey"
            columns: ["config_id"]
            isOneToOne: false
            referencedRelation: "revenue_split_configs"
            referencedColumns: ["id"]
          },
        ]
      }
      revenue_split_configs: {
        Row: {
          buyback_pct: number | null
          buyback_wallet: string | null
          contract_id: string | null
          created_at: string
          creator_id: string
          creator_pct: number | null
          curator_id: string | null
          curator_pct: number | null
          id: string
          is_active: boolean
          listing_id: string | null
          locked_at: string | null
          locked_platform_fee_bps: number | null
          splits_hash: string | null
          updated_at: string
          work_id: string | null
        }
        ComputedFields: never
        Insert: {
          buyback_pct?: number | null
          buyback_wallet?: string | null
          contract_id?: string | null
          created_at?: string
          creator_id: string
          creator_pct?: number | null
          curator_id?: string | null
          curator_pct?: number | null
          id?: string
          is_active?: boolean
          listing_id?: string | null
          locked_at?: string | null
          locked_platform_fee_bps?: number | null
          splits_hash?: string | null
          updated_at?: string
          work_id?: string | null
        }
        Update: {
          buyback_pct?: number | null
          buyback_wallet?: string | null
          contract_id?: string | null
          created_at?: string
          creator_id?: string
          creator_pct?: number | null
          curator_id?: string | null
          curator_pct?: number | null
          id?: string
          is_active?: boolean
          listing_id?: string | null
          locked_at?: string | null
          locked_platform_fee_bps?: number | null
          splits_hash?: string | null
          updated_at?: string
          work_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "revenue_split_configs_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "project_contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "revenue_split_configs_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "marketplace_listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "revenue_split_configs_work_id_fkey"
            columns: ["work_id"]
            isOneToOne: false
            referencedRelation: "works"
            referencedColumns: ["id"]
          },
        ]
      }
      revenue_split_logs: {
        Row: {
          buyback_amount: number
          config_id: string
          created_at: string
          creator_amount: number
          curator_amount: number
          id: string
          platform_amount: number | null
          platform_fee_bps: number | null
          purchase_id: string | null
          solana_signature: string | null
          splits: Json | null
          splits_hash: string | null
          total_amount: number
        }
        ComputedFields: never
        Insert: {
          buyback_amount?: number
          config_id: string
          created_at?: string
          creator_amount: number
          curator_amount?: number
          id?: string
          platform_amount?: number | null
          platform_fee_bps?: number | null
          purchase_id?: string | null
          solana_signature?: string | null
          splits?: Json | null
          splits_hash?: string | null
          total_amount: number
        }
        Update: {
          buyback_amount?: number
          config_id?: string
          created_at?: string
          creator_amount?: number
          curator_amount?: number
          id?: string
          platform_amount?: number | null
          platform_fee_bps?: number | null
          purchase_id?: string | null
          solana_signature?: string | null
          splits?: Json | null
          splits_hash?: string | null
          total_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "revenue_split_logs_config_id_fkey"
            columns: ["config_id"]
            isOneToOne: false
            referencedRelation: "revenue_split_configs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "revenue_split_logs_purchase_id_fkey"
            columns: ["purchase_id"]
            isOneToOne: false
            referencedRelation: "purchases"
            referencedColumns: ["id"]
          },
        ]
      }
      reviews: {
        Row: {
          comment: string | null
          created_at: string
          id: string
          listing_id: string
          rating: number
          reviewer_id: string
          seller_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          created_at?: string
          id?: string
          listing_id: string
          rating: number
          reviewer_id: string
          seller_id: string
          updated_at?: string
        }
        Update: {
          comment?: string | null
          created_at?: string
          id?: string
          listing_id?: string
          rating?: number
          reviewer_id?: string
          seller_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reviews_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "marketplace_listings"
            referencedColumns: ["id"]
          },
        ]
      }
      reward_daily_caps: {
        Row: {
          action_type: string
          amount: number
          created_at: string
          description: string | null
          enabled: boolean
          per_day_amount_cap: number | null
          per_day_cap: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action_type: string
          amount: number
          created_at?: string
          description?: string | null
          enabled?: boolean
          per_day_amount_cap?: number | null
          per_day_cap: number
          updated_at?: string
        }
        Update: {
          action_type?: string
          amount?: number
          created_at?: string
          description?: string | null
          enabled?: boolean
          per_day_amount_cap?: number | null
          per_day_cap?: number
          updated_at?: string
        }
        Relationships: []
      }
      rhoze_booking_ledger: {
        Row: {
          booking_id: string | null
          created_at: string
          description: string | null
          entry_kind: string
          host_id: string | null
          id: string
          metadata: NonNullable<Json>
          payer_wallet: string | null
          rate_rhoze_per_usd: number
          rhoze_amount: number
          service_id: string | null
          solana_signature: string | null
          space_id: string | null
          usd_value: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          booking_id?: string | null
          created_at?: string
          description?: string | null
          entry_kind?: string
          host_id?: string | null
          id?: string
          metadata?: NonNullable<Json>
          payer_wallet?: string | null
          rate_rhoze_per_usd?: number
          rhoze_amount: number
          service_id?: string | null
          solana_signature?: string | null
          space_id?: string | null
          usd_value: number
          user_id: string
        }
        Update: {
          booking_id?: string | null
          created_at?: string
          description?: string | null
          entry_kind?: string
          host_id?: string | null
          id?: string
          metadata?: NonNullable<Json>
          payer_wallet?: string | null
          rate_rhoze_per_usd?: number
          rhoze_amount?: number
          service_id?: string | null
          solana_signature?: string | null
          space_id?: string | null
          usd_value?: number
          user_id?: string
        }
        Relationships: []
      }
      rhozeland_account_links: {
        Row: {
          display_name: string | null
          email: string
          linked_at: string
          rhozeland_user_id: string
          socials: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          display_name?: string | null
          email: string
          linked_at?: string
          rhozeland_user_id: string
          socials?: NonNullable<Json>
          user_id: string
        }
        Update: {
          display_name?: string | null
          email?: string
          linked_at?: string
          rhozeland_user_id?: string
          socials?: NonNullable<Json>
          user_id?: string
        }
        Relationships: []
      }
      rhozeland_handoff_imports: {
        Row: {
          created_at: string
          id: string
          pitch_id: string | null
          source_ref: string
          status: string
          token_jti: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          pitch_id?: string | null
          source_ref: string
          status?: string
          token_jti?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          pitch_id?: string | null
          source_ref?: string
          status?: string
          token_jti?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rhozeland_handoff_imports_pitch_id_fkey"
            columns: ["pitch_id"]
            isOneToOne: false
            referencedRelation: "pitches"
            referencedColumns: ["id"]
          },
        ]
      }
      rhozeland_points_ledger: {
        Row: {
          created_at: string
          id: string
          kind: string | null
          points: number
          reference: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind?: string | null
          points?: number
          reference?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string | null
          points?: number
          reference?: string | null
          user_id?: string
        }
        Relationships: []
      }
      saved_items: {
        Row: {
          created_at: string
          id: string
          item_id: string
          item_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          item_id: string
          item_type: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          item_id?: string
          item_type?: string
          user_id?: string
        }
        Relationships: []
      }
      saved_pitches: {
        Row: {
          created_at: string
          pitch_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          pitch_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          pitch_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_pitches_pitch_id_fkey"
            columns: ["pitch_id"]
            isOneToOne: false
            referencedRelation: "pitches"
            referencedColumns: ["id"]
          },
        ]
      }
      services: {
        Row: {
          category: string
          created_at: string
          credits_cost: number
          description: string | null
          duration_hours: number
          id: string
          image_url: string | null
          is_active: boolean
          non_member_rate: number | null
          revisions_info: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          credits_cost?: number
          description?: string | null
          duration_hours?: number
          id?: string
          image_url?: string | null
          is_active?: boolean
          non_member_rate?: number | null
          revisions_info?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          credits_cost?: number
          description?: string | null
          duration_hours?: number
          id?: string
          image_url?: string | null
          is_active?: boolean
          non_member_rate?: number | null
          revisions_info?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      smartboard_items: {
        Row: {
          content: string | null
          content_type: string
          created_at: string
          file_url: string | null
          id: string
          item_height: number | null
          item_width: number | null
          link_url: string | null
          position_x: number | null
          position_y: number | null
          smartboard_id: string
          title: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content?: string | null
          content_type?: string
          created_at?: string
          file_url?: string | null
          id?: string
          item_height?: number | null
          item_width?: number | null
          link_url?: string | null
          position_x?: number | null
          position_y?: number | null
          smartboard_id: string
          title?: string | null
          user_id: string
        }
        Update: {
          content?: string | null
          content_type?: string
          created_at?: string
          file_url?: string | null
          id?: string
          item_height?: number | null
          item_width?: number | null
          link_url?: string | null
          position_x?: number | null
          position_y?: number | null
          smartboard_id?: string
          title?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "smartboard_items_smartboard_id_fkey"
            columns: ["smartboard_id"]
            isOneToOne: false
            referencedRelation: "smartboards"
            referencedColumns: ["id"]
          },
        ]
      }
      smartboard_members: {
        Row: {
          created_at: string
          id: string
          role: string
          smartboard_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role?: string
          smartboard_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: string
          smartboard_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "smartboard_members_smartboard_id_fkey"
            columns: ["smartboard_id"]
            isOneToOne: false
            referencedRelation: "smartboards"
            referencedColumns: ["id"]
          },
        ]
      }
      smartboard_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          smartboard_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          smartboard_id: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          smartboard_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "smartboard_messages_smartboard_id_fkey"
            columns: ["smartboard_id"]
            isOneToOne: false
            referencedRelation: "smartboards"
            referencedColumns: ["id"]
          },
        ]
      }
      smartboards: {
        Row: {
          background_blur: number | null
          background_color: string | null
          background_opacity: number | null
          background_url: string | null
          cover_color: string | null
          created_at: string
          description: string | null
          id: string
          is_public: boolean
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          background_blur?: number | null
          background_color?: string | null
          background_opacity?: number | null
          background_url?: string | null
          cover_color?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_public?: boolean
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          background_blur?: number | null
          background_color?: string | null
          background_opacity?: number | null
          background_url?: string | null
          cover_color?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_public?: boolean
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      sponsorship_packages: {
        Row: {
          amount_cad: number
          created_at: string
          deliverables: NonNullable<Json>
          id: string
          name: string
          pitch_id: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          amount_cad: number
          created_at?: string
          deliverables?: NonNullable<Json>
          id?: string
          name: string
          pitch_id: string
          sort_order?: number
        }
        Update: {
          amount_cad?: number
          created_at?: string
          deliverables?: NonNullable<Json>
          id?: string
          name?: string
          pitch_id?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "sponsorship_packages_pitch_id_fkey"
            columns: ["pitch_id"]
            isOneToOne: false
            referencedRelation: "pitches"
            referencedColumns: ["id"]
          },
        ]
      }
      sponsorship_requests: {
        Row: {
          agreement_accepted_at: string
          agreement_version: string
          company_name: string
          contact_email: string
          created_at: string
          id: string
          note: string
          package_id: string | null
          pitch_id: string
          square_invoice_id: string | null
          square_order_id: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agreement_accepted_at?: string
          agreement_version: string
          company_name: string
          contact_email: string
          created_at?: string
          id?: string
          note?: string
          package_id?: string | null
          pitch_id: string
          square_invoice_id?: string | null
          square_order_id?: string | null
          status?: string
          user_id: string
        }
        Update: {
          agreement_accepted_at?: string
          agreement_version?: string
          company_name?: string
          contact_email?: string
          created_at?: string
          id?: string
          note?: string
          package_id?: string | null
          pitch_id?: string
          square_invoice_id?: string | null
          square_order_id?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sponsorship_requests_agreement_version_fkey"
            columns: ["agreement_version"]
            isOneToOne: false
            referencedRelation: "agreement_versions"
            referencedColumns: ["version"]
          },
          {
            foreignKeyName: "sponsorship_requests_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "sponsorship_packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sponsorship_requests_pitch_id_fkey"
            columns: ["pitch_id"]
            isOneToOne: false
            referencedRelation: "pitches"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_members: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string
          id: string
          is_available: boolean
          specialties: string[] | null
          status: string
          studio_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name: string
          id?: string
          is_available?: boolean
          specialties?: string[] | null
          status?: string
          studio_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string
          id?: string
          is_available?: boolean
          specialties?: string[] | null
          status?: string
          studio_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_members_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "studios"
            referencedColumns: ["id"]
          },
        ]
      }
      studio_applications: {
        Row: {
          admin_notes: string | null
          contact_email: string | null
          created_at: string
          description: string | null
          id: string
          location: string | null
          portfolio_url: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          studio_name: string
          user_id: string
          website_url: string | null
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          contact_email?: string | null
          created_at?: string
          description?: string | null
          id?: string
          location?: string | null
          portfolio_url?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          studio_name: string
          user_id: string
          website_url?: string | null
        }
        Update: {
          admin_notes?: string | null
          contact_email?: string | null
          created_at?: string
          description?: string | null
          id?: string
          location?: string | null
          portfolio_url?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          studio_name?: string
          user_id?: string
          website_url?: string | null
        }
        Relationships: []
      }
      studio_availability: {
        Row: {
          day_of_week: number
          end_time: string
          id: string
          is_available: boolean
          start_time: string
          studio_id: string
        }
        ComputedFields: never
        Insert: {
          day_of_week: number
          end_time?: string
          id?: string
          is_available?: boolean
          start_time?: string
          studio_id: string
        }
        Update: {
          day_of_week?: number
          end_time?: string
          id?: string
          is_available?: boolean
          start_time?: string
          studio_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "studio_availability_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "studios"
            referencedColumns: ["id"]
          },
        ]
      }
      studio_bookings: {
        Row: {
          created_at: string
          end_time: string
          guest_count: number | null
          id: string
          notes: string | null
          payment_method: string | null
          start_time: string
          status: string
          studio_id: string
          total_price: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          end_time: string
          guest_count?: number | null
          id?: string
          notes?: string | null
          payment_method?: string | null
          start_time: string
          status?: string
          studio_id: string
          total_price: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          end_time?: string
          guest_count?: number | null
          id?: string
          notes?: string | null
          payment_method?: string | null
          start_time?: string
          status?: string
          studio_id?: string
          total_price?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "studio_bookings_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "studios"
            referencedColumns: ["id"]
          },
        ]
      }
      studio_global_services: {
        Row: {
          created_at: string
          id: string
          service_id: string
          studio_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          service_id: string
          studio_id: string
        }
        Update: {
          created_at?: string
          id?: string
          service_id?: string
          studio_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "studio_global_services_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "studio_global_services_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "studios"
            referencedColumns: ["id"]
          },
        ]
      }
      studio_reviews: {
        Row: {
          booking_id: string | null
          comment: string | null
          created_at: string
          id: string
          rating: number
          studio_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          booking_id?: string | null
          comment?: string | null
          created_at?: string
          id?: string
          rating: number
          studio_id: string
          user_id: string
        }
        Update: {
          booking_id?: string | null
          comment?: string | null
          created_at?: string
          id?: string
          rating?: number
          studio_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "studio_reviews_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "studio_bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "studio_reviews_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "studios"
            referencedColumns: ["id"]
          },
        ]
      }
      studio_services: {
        Row: {
          category: string
          created_at: string
          description: string | null
          duration_hours: number | null
          id: string
          is_active: boolean
          price: number | null
          sort_order: number
          studio_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          description?: string | null
          duration_hours?: number | null
          id?: string
          is_active?: boolean
          price?: number | null
          sort_order?: number
          studio_id: string
          title: string
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          description?: string | null
          duration_hours?: number | null
          id?: string
          is_active?: boolean
          price?: number | null
          sort_order?: number
          studio_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "studio_services_studio_id_fkey"
            columns: ["studio_id"]
            isOneToOne: false
            referencedRelation: "studios"
            referencedColumns: ["id"]
          },
        ]
      }
      studio_settings: {
        Row: {
          id: string
          key: string
          updated_at: string
          updated_by: string | null
          value: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          key: string
          updated_at?: string
          updated_by?: string | null
          value?: string | null
        }
        Update: {
          id?: string
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: string | null
        }
        Relationships: []
      }
      studios: {
        Row: {
          address: string | null
          amenities: string[] | null
          category: string
          city: string | null
          country: string | null
          cover_image_url: string | null
          created_at: string
          currency: string
          daily_rate: number | null
          description: string | null
          equipment: string[] | null
          gallery_urls: string[] | null
          hourly_rate: number
          id: string
          is_active: boolean
          location: string | null
          max_guests: number | null
          name: string
          owner_id: string
          parking_info: string | null
          rating_avg: number | null
          review_count: number | null
          rules: string | null
          short_description: string | null
          show_price: boolean
          state: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          amenities?: string[] | null
          category?: string
          city?: string | null
          country?: string | null
          cover_image_url?: string | null
          created_at?: string
          currency?: string
          daily_rate?: number | null
          description?: string | null
          equipment?: string[] | null
          gallery_urls?: string[] | null
          hourly_rate?: number
          id?: string
          is_active?: boolean
          location?: string | null
          max_guests?: number | null
          name: string
          owner_id: string
          parking_info?: string | null
          rating_avg?: number | null
          review_count?: number | null
          rules?: string | null
          short_description?: string | null
          show_price?: boolean
          state?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          amenities?: string[] | null
          category?: string
          city?: string | null
          country?: string | null
          cover_image_url?: string | null
          created_at?: string
          currency?: string
          daily_rate?: number | null
          description?: string | null
          equipment?: string[] | null
          gallery_urls?: string[] | null
          hourly_rate?: number
          id?: string
          is_active?: boolean
          location?: string | null
          max_guests?: number | null
          name?: string
          owner_id?: string
          parking_info?: string | null
          rating_avg?: number | null
          review_count?: number | null
          rules?: string | null
          short_description?: string | null
          show_price?: boolean
          state?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      tasks: {
        Row: {
          completed: boolean | null
          created_at: string
          description: string | null
          due_date: string | null
          id: string
          priority: string | null
          project_id: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed?: boolean | null
          created_at?: string
          description?: string | null
          due_date?: string | null
          id?: string
          priority?: string | null
          project_id: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          completed?: boolean | null
          created_at?: string
          description?: string | null
          due_date?: string | null
          id?: string
          priority?: string | null
          project_id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      usdc_refunds: {
        Row: {
          amount_cad: number
          created_at: string
          id: string
          payer_wallet: string
          pitch_id: string
          pledge_id: string
          sent_at: string | null
          sent_by: string | null
          status: string
          tx_signature: string | null
          usdc_received: number | null
        }
        ComputedFields: never
        Insert: {
          amount_cad: number
          created_at?: string
          id?: string
          payer_wallet: string
          pitch_id: string
          pledge_id: string
          sent_at?: string | null
          sent_by?: string | null
          status?: string
          tx_signature?: string | null
          usdc_received?: number | null
        }
        Update: {
          amount_cad?: number
          created_at?: string
          id?: string
          payer_wallet?: string
          pitch_id?: string
          pledge_id?: string
          sent_at?: string | null
          sent_by?: string | null
          status?: string
          tx_signature?: string | null
          usdc_received?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "usdc_refunds_pitch_id_fkey"
            columns: ["pitch_id"]
            isOneToOne: false
            referencedRelation: "pitches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "usdc_refunds_pledge_id_fkey"
            columns: ["pledge_id"]
            isOneToOne: true
            referencedRelation: "pledges"
            referencedColumns: ["id"]
          },
        ]
      }
      user_badges: {
        Row: {
          awarded_at: string
          awarded_by: string | null
          badge_id: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          awarded_at?: string
          awarded_by?: string | null
          badge_id: string
          id?: string
          user_id: string
        }
        Update: {
          awarded_at?: string
          awarded_by?: string | null
          badge_id?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_badges_badge_id_fkey"
            columns: ["badge_id"]
            isOneToOne: false
            referencedRelation: "badges"
            referencedColumns: ["id"]
          },
        ]
      }
      user_buddies: {
        Row: {
          addressee_id: string
          created_at: string
          id: string
          requester_id: string
          status: Database["public"]["Enums"]["buddy_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          addressee_id: string
          created_at?: string
          id?: string
          requester_id: string
          status?: Database["public"]["Enums"]["buddy_status"]
          updated_at?: string
        }
        Update: {
          addressee_id?: string
          created_at?: string
          id?: string
          requester_id?: string
          status?: Database["public"]["Enums"]["buddy_status"]
          updated_at?: string
        }
        Relationships: []
      }
      user_credits: {
        Row: {
          balance: number
          created_at: string
          id: string
          last_reward_login: string | null
          reward_streak: number
          subscription_end: string | null
          subscription_start: string | null
          tier: string
          tier_credits_monthly: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance?: number
          created_at?: string
          id?: string
          last_reward_login?: string | null
          reward_streak?: number
          subscription_end?: string | null
          subscription_start?: string | null
          tier?: string
          tier_credits_monthly?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          balance?: number
          created_at?: string
          id?: string
          last_reward_login?: string | null
          reward_streak?: number
          subscription_end?: string | null
          subscription_start?: string | null
          tier?: string
          tier_credits_monthly?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_notes: {
        Row: {
          body: string
          created_at: string
          expires_at: string
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          expires_at?: string
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          expires_at?: string
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_streaks: {
        Row: {
          current_streak: number
          last_active_at: string | null
          last_milestone_at: string | null
          longest_streak: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          current_streak?: number
          last_active_at?: string | null
          last_milestone_at?: string | null
          longest_streak?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          current_streak?: number
          last_active_at?: string | null
          last_milestone_at?: string | null
          longest_streak?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      waitlist: {
        Row: {
          created_at: string
          email: string
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
        }
        Relationships: []
      }
      wallet_change_requests: {
        Row: {
          admin_note: string | null
          created_at: string
          current_wallet: string
          id: string
          processed_at: string | null
          processed_by: string | null
          reason: string | null
          requested_wallet: string
          status: string
          updated_at: string
          user_id: string
          verification_id: string | null
        }
        ComputedFields: never
        Insert: {
          admin_note?: string | null
          created_at?: string
          current_wallet: string
          id?: string
          processed_at?: string | null
          processed_by?: string | null
          reason?: string | null
          requested_wallet: string
          status?: string
          updated_at?: string
          user_id: string
          verification_id?: string | null
        }
        Update: {
          admin_note?: string | null
          created_at?: string
          current_wallet?: string
          id?: string
          processed_at?: string | null
          processed_by?: string | null
          reason?: string | null
          requested_wallet?: string
          status?: string
          updated_at?: string
          user_id?: string
          verification_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "wallet_change_requests_verification_id_fkey"
            columns: ["verification_id"]
            isOneToOne: false
            referencedRelation: "wallet_verification_challenges"
            referencedColumns: ["id"]
          },
        ]
      }
      wallet_verification_challenges: {
        Row: {
          consumed_at: string | null
          created_at: string
          expires_at: string
          id: string
          issued_at: string
          message: string
          nonce: string
          purpose: string
          replaces_wallet: string | null
          user_id: string
          verified_at: string | null
          wallet_address: string
        }
        ComputedFields: never
        Insert: {
          consumed_at?: string | null
          created_at?: string
          expires_at: string
          id?: string
          issued_at?: string
          message: string
          nonce: string
          purpose?: string
          replaces_wallet?: string | null
          user_id: string
          verified_at?: string | null
          wallet_address: string
        }
        Update: {
          consumed_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          issued_at?: string
          message?: string
          nonce?: string
          purpose?: string
          replaces_wallet?: string | null
          user_id?: string
          verified_at?: string | null
          wallet_address?: string
        }
        Relationships: []
      }
      withdrawal_requests: {
        Row: {
          admin_note: string | null
          amount: number
          created_at: string
          id: string
          payout_details: Json | null
          payout_method: string
          processed_at: string | null
          processed_by: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_note?: string | null
          amount: number
          created_at?: string
          id?: string
          payout_details?: Json | null
          payout_method?: string
          processed_at?: string | null
          processed_by?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          admin_note?: string | null
          amount?: number
          created_at?: string
          id?: string
          payout_details?: Json | null
          payout_method?: string
          processed_at?: string | null
          processed_by?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      work_attachments: {
        Row: {
          attached_by: string
          created_at: string
          id: string
          note: string | null
          role: string
          target_id: string
          target_type: string
          work_id: string
        }
        ComputedFields: never
        Insert: {
          attached_by: string
          created_at?: string
          id?: string
          note?: string | null
          role?: string
          target_id: string
          target_type: string
          work_id: string
        }
        Update: {
          attached_by?: string
          created_at?: string
          id?: string
          note?: string | null
          role?: string
          target_id?: string
          target_type?: string
          work_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_attachments_work_id_fkey"
            columns: ["work_id"]
            isOneToOne: false
            referencedRelation: "works"
            referencedColumns: ["id"]
          },
        ]
      }
      work_verification_requests: {
        Row: {
          applicant_id: string
          applicant_note: string | null
          created_at: string
          decided_at: string | null
          id: string
          review_note: string | null
          reviewer_id: string | null
          status: string
          supporting_urls: string[]
          updated_at: string
          work_id: string
        }
        ComputedFields: never
        Insert: {
          applicant_id: string
          applicant_note?: string | null
          created_at?: string
          decided_at?: string | null
          id?: string
          review_note?: string | null
          reviewer_id?: string | null
          status?: string
          supporting_urls?: string[]
          updated_at?: string
          work_id: string
        }
        Update: {
          applicant_id?: string
          applicant_note?: string | null
          created_at?: string
          decided_at?: string | null
          id?: string
          review_note?: string | null
          reviewer_id?: string | null
          status?: string
          supporting_urls?: string[]
          updated_at?: string
          work_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_verification_requests_work_id_fkey"
            columns: ["work_id"]
            isOneToOne: false
            referencedRelation: "works"
            referencedColumns: ["id"]
          },
        ]
      }
      works: {
        Row: {
          anchored_at: string | null
          archived_at: string | null
          content_hash: string
          created_at: string
          description: string | null
          file_name: string | null
          file_size: number | null
          file_url: string | null
          gating: Json | null
          id: string
          is_unverified: boolean
          kind: string
          linked_token_image_url: string | null
          linked_token_mint: string | null
          linked_token_name: string | null
          linked_token_ticker: string | null
          mime_type: string | null
          solana_signature: string | null
          thumbnail_url: string | null
          title: string
          updated_at: string
          user_id: string
          visibility: string
        }
        ComputedFields: never
        Insert: {
          anchored_at?: string | null
          archived_at?: string | null
          content_hash: string
          created_at?: string
          description?: string | null
          file_name?: string | null
          file_size?: number | null
          file_url?: string | null
          gating?: Json | null
          id?: string
          is_unverified?: boolean
          kind?: string
          linked_token_image_url?: string | null
          linked_token_mint?: string | null
          linked_token_name?: string | null
          linked_token_ticker?: string | null
          mime_type?: string | null
          solana_signature?: string | null
          thumbnail_url?: string | null
          title: string
          updated_at?: string
          user_id: string
          visibility?: string
        }
        Update: {
          anchored_at?: string | null
          archived_at?: string | null
          content_hash?: string
          created_at?: string
          description?: string | null
          file_name?: string | null
          file_size?: number | null
          file_url?: string | null
          gating?: Json | null
          id?: string
          is_unverified?: boolean
          kind?: string
          linked_token_image_url?: string | null
          linked_token_mint?: string | null
          linked_token_name?: string | null
          linked_token_ticker?: string | null
          mime_type?: string | null
          solana_signature?: string | null
          thumbnail_url?: string | null
          title?: string
          updated_at?: string
          user_id?: string
          visibility?: string
        }
        Relationships: []
      }
    }
    Views: {
      coin_trades_public: {
        Row: {
          created_at: string | null
          fee_sol: number | null
          id: string | null
          launch_id: string | null
          price_per_token: number | null
          side: string | null
          sol_amount: number | null
          token_amount: number | null
          trader_hash: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          fee_sol?: number | null
          id?: string | null
          launch_id?: string | null
          price_per_token?: number | null
          side?: string | null
          sol_amount?: number | null
          token_amount?: number | null
          trader_hash?: never
        }
        Update: {
          created_at?: string | null
          fee_sol?: number | null
          id?: string | null
          launch_id?: string | null
          price_per_token?: number | null
          side?: string | null
          sol_amount?: number | null
          token_amount?: number | null
          trader_hash?: never
        }
        Relationships: [
          {
            foreignKeyName: "coin_trades_launch_id_fkey"
            columns: ["launch_id"]
            isOneToOne: false
            referencedRelation: "coin_launches"
            referencedColumns: ["id"]
          },
        ]
      }
      creator_tokens_public: {
        Row: {
          archetype: string | null
          avatar_url: string | null
          bio: string | null
          display_name: string | null
          id: string | null
          is_public: boolean | null
          show_token_chip: boolean | null
          token_mint_address: string | null
          token_ticker: string | null
          user_id: string | null
          username: string | null
          verification_status: string | null
        }
        ComputedFields: never
        Insert: {
          archetype?: string | null
          avatar_url?: string | null
          bio?: string | null
          display_name?: string | null
          id?: string | null
          is_public?: boolean | null
          show_token_chip?: boolean | null
          token_mint_address?: string | null
          token_ticker?: string | null
          user_id?: string | null
          username?: string | null
          verification_status?: string | null
        }
        Update: {
          archetype?: string | null
          avatar_url?: string | null
          bio?: string | null
          display_name?: string | null
          id?: string | null
          is_public?: boolean | null
          show_token_chip?: boolean | null
          token_mint_address?: string | null
          token_ticker?: string | null
          user_id?: string | null
          username?: string | null
          verification_status?: string | null
        }
        Relationships: []
      }
      pitch_progress: {
        Row: {
          backer_count: number | null
          percent: number | null
          pitch_id: string | null
          total_pledged: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      profiles_public: {
        Row: {
          avatar_url: string | null
          display_name: string | null
          user_id: string | null
          username: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          display_name?: string | null
          user_id?: string | null
          username?: string | null
        }
        Update: {
          avatar_url?: string | null
          display_name?: string | null
          user_id?: string | null
          username?: string | null
        }
        Relationships: []
      }
      project_roster_public: {
        Row: {
          display_name: string | null
          handoff_id: string | null
          id: string | null
          project_id: string | null
          role: string | null
          suggested_split_percent: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "project_members_handoff_id_fkey"
            columns: ["handoff_id"]
            isOneToOne: false
            referencedRelation: "distribution_handoffs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_members_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      _coin_drops_remaining: { Args: { _user: string }; Returns: number }
      _graduate_launch_payout: { Args: { _launch_id: string }; Returns: Json }
      adjust_user_credits: {
        Args: {
          _amount: number
          _description: string
          _payment_method?: string
          _type: string
          _user_id: string
        }
        Returns: undefined
      }
      approve_pending_reward: {
        Args: { _admin_id: string; _note?: string; _reward_id: string }
        Returns: undefined
      }
      approve_pending_rewards_batch: {
        Args: { _admin_id: string; _reward_ids: string[] }
        Returns: number
      }
      approve_verified_artist_token_submission: {
        Args: { _challenge_id: string; _user_id: string }
        Returns: {
          approved_at: string
          mint_address: string
          ticker: string
        }[]
      }
      approve_work_verification: {
        Args: {
          _request_id: string
          _review_note?: string
          _solana_signature: string
        }
        Returns: undefined
      }
      are_buddies: { Args: { _a: string; _b: string }; Returns: boolean }
      assign_project_stage: {
        Args: { p_assignee_id: string; p_goal_id: string }
        Returns: undefined
      }
      award_engagement_reward: {
        Args: {
          _action_type: string
          _description?: string
          _reference_id?: string
          _user_id: string
        }
        Returns: Json
      }
      award_rhoze: {
        Args: { _amount: number; _description: string; _user_id: string }
        Returns: undefined
      }
      backer_trending_feed: {
        Args: Record<PropertyKey, never>
        Returns: {
          backed_sol: number
          backer_tokenized: boolean
          backing_count: number
          cover_image_url: string
          description: string
          devnet_treasury: string
          id: string
          linked_token_mint: string
          linked_token_ticker: string
          pitch_ask_cad: number
          pitch_media_url: string
          title: string
          trending_score: number
          view_count: number
        }[]
      }
      bump_backer_view: { Args: { _project_id: string }; Returns: undefined }
      can_dm: {
        Args: { _receiver_id: string; _sender_id: string }
        Returns: boolean
      }
      can_edit_pitch: { Args: { target: string }; Returns: boolean }
      can_edit_project: {
        Args: { _project_id: string; _user_id: string }
        Returns: boolean
      }
      can_manage_event: {
        Args: { _event_id: string; _user_id: string }
        Returns: boolean
      }
      can_manage_pitch: { Args: { target: string }; Returns: boolean }
      can_manage_project: {
        Args: { _project_id: string; _user_id: string }
        Returns: boolean
      }
      can_read_smartboard_file: {
        Args: { _file_path: string; _user_id: string }
        Returns: boolean
      }
      cancel_artist_token_submission: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      cancel_coin_launch: { Args: { _launch_id: string }; Returns: undefined }
      check_username_available: {
        Args: { _username: string }
        Returns: boolean
      }
      claim_concierge_request: {
        Args: { _request_id: string }
        Returns: undefined
      }
      cleanup_old_notifications: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      close_due_pitches: { Args: Record<PropertyKey, never>; Returns: number }
      complete_project_early: {
        Args: { _contract_id: string; _reason?: string; _requester_id: string }
        Returns: undefined
      }
      complete_rhoze_claim: {
        Args: { p_claim_id: string; p_signature: string }
        Returns: undefined
      }
      compute_proposal_terms_hash: {
        Args: { _proposal_id: string }
        Returns: string
      }
      convert_concierge_request: {
        Args: { _request_id: string }
        Returns: string
      }
      convert_inquiry_to_project: {
        Args: {
          _inquiry_id: string
          _receiver_id: string
          _total_credits?: number
        }
        Returns: Json
      }
      count_locked_works_for_creator: {
        Args: { _creator_id: string }
        Returns: number
      }
      create_coin_launch: {
        Args: {
          _creator_fee_bps?: number
          _description?: string
          _image_url?: string
          _lp_lock_months?: number
          _name: string
          _platform_fee_bps?: number
          _ticker: string
          _work_id: string
        }
        Returns: string
      }
      create_drop_coin_launch: {
        Args: {
          _creator_fee_bps?: number
          _description?: string
          _event_id?: string
          _image_url?: string
          _lp_lock_months?: number
          _name: string
          _platform_fee_bps?: number
          _space_id?: string
          _ticker: string
        }
        Returns: string
      }
      create_profile_coin_launch: {
        Args: {
          _creator_fee_bps?: number
          _description?: string
          _image_url?: string
          _lp_lock_months?: number
          _name: string
          _platform_fee_bps?: number
          _ticker: string
        }
        Returns: string
      }
      create_project_with_owner:
        | {
            Args: {
              _cover_color?: string
              _description?: string
              _project_type?: string
              _scope_of_work?: string
              _status?: string
              _title: string
              _vision?: string
            }
            Returns: {
              backer_tokenized: boolean
              backer_view_count: number
              categories: string[] | null
              cheer_count: number
              client_name: string | null
              collab_platform_fee_bps: number
              cover_color: string | null
              cover_image_url: string | null
              created_at: string
              curator_id: string | null
              currency: string
              description: string | null
              devnet_treasury: string | null
              featured_visual_external_url: string | null
              featured_visual_mime: string | null
              featured_visual_title: string | null
              featured_visual_url: string | null
              id: string
              intake_tier: Database["public"]["Enums"]["project_intake_tier"]
              is_estimate: boolean
              is_public: boolean
              linked_token_id: string | null
              linked_token_image_url: string | null
              linked_token_mint: string | null
              linked_token_name: string | null
              linked_token_ticker: string | null
              pitch_ask_cad: number | null
              pitch_media_url: string | null
              platform_fee_bps_override: number | null
              project_type: string | null
              public_slug: string | null
              runtime_notes: string | null
              scope_of_work: string | null
              status: string
              team_splits_locked_at: string | null
              title: string
              tokenize_ready: boolean
              total_budget: number
              updated_at: string
              user_id: string
              vision: string | null
            }
            SetofOptions: {
              from: "*"
              to: "projects"
              isOneToOne: true
              isSetofReturn: false
            }
          }
        | {
            Args: {
              _cover_color?: string
              _cover_image_url?: string
              _description?: string
              _project_type?: string
              _scope_of_work?: string
              _status?: string
              _title: string
              _vision?: string
            }
            Returns: {
              backer_tokenized: boolean
              backer_view_count: number
              categories: string[] | null
              cheer_count: number
              client_name: string | null
              collab_platform_fee_bps: number
              cover_color: string | null
              cover_image_url: string | null
              created_at: string
              curator_id: string | null
              currency: string
              description: string | null
              devnet_treasury: string | null
              featured_visual_external_url: string | null
              featured_visual_mime: string | null
              featured_visual_title: string | null
              featured_visual_url: string | null
              id: string
              intake_tier: Database["public"]["Enums"]["project_intake_tier"]
              is_estimate: boolean
              is_public: boolean
              linked_token_id: string | null
              linked_token_image_url: string | null
              linked_token_mint: string | null
              linked_token_name: string | null
              linked_token_ticker: string | null
              pitch_ask_cad: number | null
              pitch_media_url: string | null
              platform_fee_bps_override: number | null
              project_type: string | null
              public_slug: string | null
              runtime_notes: string | null
              scope_of_work: string | null
              status: string
              team_splits_locked_at: string | null
              title: string
              tokenize_ready: boolean
              total_budget: number
              updated_at: string
              user_id: string
              vision: string | null
            }
            SetofOptions: {
              from: "*"
              to: "projects"
              isOneToOne: true
              isSetofReturn: false
            }
          }
      create_workspace_smartboard: {
        Args: { _kind: string; _project_id: string }
        Returns: string
      }
      decline_project_proposal: {
        Args: { _proposal_id: string; _reason?: string }
        Returns: undefined
      }
      delete_email: {
        Args: { message_id: number; queue_name: string }
        Returns: boolean
      }
      email_queue_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      enqueue_email: {
        Args: { payload: Json; queue_name: string }
        Returns: number
      }
      fail_rhoze_claim:
        | {
            Args: { p_claim_id: string; p_error_message: string }
            Returns: undefined
          }
        | {
            Args: {
              p_claim_id: string
              p_error_message: string
              p_signature: string
            }
            Returns: undefined
          }
      file_wallet_change_request: {
        Args: { _challenge_id: string; _user_id: string }
        Returns: string
      }
      find_auth_user_by_email: { Args: { p_email: string }; Returns: string }
      follow_counts: {
        Args: { p_ids: string[] }
        Returns: {
          follower_count: number
          user_id: string
        }[]
      }
      generate_rhoze_vanity_address: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_active_underwriting_rules: {
        Args: Record<PropertyKey, never>
        Returns: {
          advance_cap: number
          anchored_score_per_work: number
          base_advance_ratio: number
          diversification_floor_per_work: number
          min_advance_amount: number
          min_anchored_works: number
          min_settled_events: number
          provenance_bonus_max: number
          revenue_score_target: number
          score_weight_anchored: number
          score_weight_provenance: number
          score_weight_revenue: number
          score_weight_tenure: number
          tenure_floor_mult: number
          tenure_full_months: number
        }[]
      }
      get_admin_user_ban_info: {
        Args: { _user_id?: string }
        Returns: {
          ban_reason: string
          ban_status: string
          banned_at: string
          user_id: string
        }[]
      }
      get_coin_trades_public: {
        Args: { _launch_id: string; _limit?: number; _since?: string }
        Returns: {
          created_at: string
          fee_sol: number
          id: string
          launch_id: string
          price_per_token: number
          side: string
          sol_amount: number
          token_amount: number
          trader_hash: string
        }[]
      }
      get_concierge_contact_email: { Args: { _id: string }; Returns: string }
      get_creator_availability: {
        Args: { _creator: string; _from: string; _to: string }
        Returns: {
          end_time: string
          id: string
          start_time: string
          user_id: string
        }[]
      }
      get_creator_recurring_availability: {
        Args: { _creator: string }
        Returns: {
          end_minute: number
          id: string
          start_minute: number
          user_id: string
          weekday: number
        }[]
      }
      get_host_fiat_earnings: {
        Args: { _host_id: string }
        Returns: {
          available: number
          currency_code: string
          gross: number
          host_net: number
          paid_payouts: number
          pending_payouts: number
          platform_fee: number
          ticket_count: number
        }[]
      }
      get_host_payout_details: { Args: { _id: string }; Returns: Json }
      get_my_private_profile_fields: {
        Args: Record<PropertyKey, never>
        Returns: {
          ics_last_synced_at: string
          luma_ics_url: string
          shipping_address_line1: string
          shipping_address_line2: string
          shipping_city: string
          shipping_country: string
          shipping_state: string
          shipping_zip: string
          token_mint_address_pending: string
          token_review_note: string
          token_reviewed_at: string
          token_submission_status: string
          token_submitted_at: string
          token_ticker_pending: string
          wallet_address: string
          wallet_locked: boolean
        }[]
      }
      get_platform_fee_bps: { Args: { _user_id: string }; Returns: number }
      get_profiles_by_ids: {
        Args: { _ids: string[] }
        Returns: {
          avatar_url: string
          display_name: string
          user_id: string
        }[]
      }
      get_project_platform_fee_bps: {
        Args: { _project_id: string }
        Returns: number
      }
      get_public_profile: {
        Args: { _user_id: string }
        Returns: {
          available: boolean
          avatar_url: string
          banner_gradient: string
          banner_url: string
          bio: string
          created_at: string
          display_name: string
          headline: string
          id: string
          instagram_url: string
          is_public: boolean
          location: string
          mediums: string[]
          portfolio_url: string
          profile_background: string
          profile_layout: Json
          show_flow_posts: boolean
          show_offerings: boolean
          show_public_boards: boolean
          show_seller_stats: boolean
          skills: string[]
          tiktok_url: string
          twitter_url: string
          updated_at: string
          user_id: string
          username: string
          wallet_address: string
          youtube_url: string
        }[]
      }
      get_user_badge_ids: {
        Args: { _user: string }
        Returns: {
          badge_id: string
        }[]
      }
      get_user_token_holding: {
        Args: { _launch_id: string; _user_id: string }
        Returns: number
      }
      get_withdrawal_payout_details: { Args: { _id: string }; Returns: Json }
      has_event_ticket: {
        Args: { _event_id: string; _user_id: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      holds_creator_token: { Args: { _creator_id: string }; Returns: boolean }
      import_pitch_from_handoff: {
        Args: {
          p_creator_id: string
          p_handoff_id: string
          p_roadmap: Json
          p_team: Json
        }
        Returns: string
      }
      is_admin_or_curator: { Args: { _user_id: string }; Returns: boolean }
      is_contract_party: {
        Args: { _contract_id: string; _user_id: string }
        Returns: boolean
      }
      is_drop_room_member: {
        Args: { _room_id: string; _user_id: string }
        Returns: boolean
      }
      is_event_host: {
        Args: { _event_id: string; _user_id: string }
        Returns: boolean
      }
      is_group_member: {
        Args: { _group_id: string; _user_id: string }
        Returns: boolean
      }
      is_project_member: {
        Args: { _project_id: string; _user_id: string }
        Returns: boolean
      }
      is_proposal_party: {
        Args: { _proposal_id: string; _user_id: string }
        Returns: boolean
      }
      is_public_smartboard_file: {
        Args: { _file_path: string }
        Returns: boolean
      }
      is_split_collaborator: {
        Args: { _config_id: string; _user_id: string }
        Returns: boolean
      }
      is_subscribed_to: {
        Args: { _creator_id: string; _min_tier?: string }
        Returns: boolean
      }
      is_verified_artist: { Args: { _user_id: string }; Returns: boolean }
      link_rhozeland_account: {
        Args: {
          p_created: boolean
          p_display_name: string
          p_email: string
          p_external_user_id: string
          p_user_id: string
        }
        Returns: undefined
      }
      link_verified_wallet: {
        Args: { _challenge_id: string; _user_id: string }
        Returns: string
      }
      list_my_buddies: {
        Args: Record<PropertyKey, never>
        Returns: {
          avatar_url: string
          buddied_at: string
          buddy_id: string
          display_name: string
          note_body: string
          note_expires_at: string
          username: string
        }[]
      }
      lock_escrow_credits: {
        Args: { _amount: number; _client_id: string; _contract_id: string }
        Returns: undefined
      }
      lock_project_team_splits: {
        Args: { p_project_id: string }
        Returns: undefined
      }
      lock_split_config: {
        Args: { _config_id: string }
        Returns: {
          buyback_pct: number | null
          buyback_wallet: string | null
          contract_id: string | null
          created_at: string
          creator_id: string
          creator_pct: number | null
          curator_id: string | null
          curator_pct: number | null
          id: string
          is_active: boolean
          listing_id: string | null
          locked_at: string | null
          locked_platform_fee_bps: number | null
          splits_hash: string | null
          updated_at: string
          work_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "revenue_split_configs"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      lookup_referral_code: {
        Args: { _code: string }
        Returns: {
          code: string
          reward_rhoze: number
          valid: boolean
        }[]
      }
      lookup_user_by_display_name: {
        Args: { _name: string }
        Returns: {
          display_name: string
          user_id: string
        }[]
      }
      mark_usdc_refund_sent: {
        Args: { p_refund_id: string; p_signature: string }
        Returns: undefined
      }
      move_to_dlq: {
        Args: {
          dlq_name: string
          message_id: number
          payload: Json
          source_queue: string
        }
        Returns: number
      }
      my_pitch_edit_ids: { Args: Record<PropertyKey, never>; Returns: string[] }
      notify_artist_followers: {
        Args: {
          _artist_id: string
          _body: string
          _exclude_user: string
          _link: string
          _title: string
          _type: string
        }
        Returns: undefined
      }
      notify_project_supporters: {
        Args: {
          _body: string
          _exclude_user: string
          _link: string
          _project_id: string
          _title: string
          _type: string
        }
        Returns: undefined
      }
      notify_user: {
        Args: {
          p_body?: string
          p_link?: string
          p_title: string
          p_type: string
          p_user_id: string
        }
        Returns: string
      }
      pitch_like_counts: {
        Args: { p_ids: string[] }
        Returns: {
          like_count: number
          pitch_id: string
        }[]
      }
      pitch_progress_rows: {
        Args: Record<PropertyKey, never>
        Returns: {
          backer_count: number
          percent: number
          pitch_id: string
          total_pledged: number
        }[]
      }
      pitch_public_backers: {
        Args: { p_pitch_id: string }
        Returns: {
          avatar_url: string
          backed_at: string
          display_name: string
          reward_tier: string
        }[]
      }
      pitch_team_backers: {
        Args: { p_pitch_id: string }
        Returns: {
          amount_cad: number
          avatar_url: string
          backed_at: string
          backer_id: string
          currency: string
          display_name: string
          pass_label: string
          payment_rail: string
          profile_public: boolean
          reward_tier: string
          row_id: string
          status: string
          usdc_received: number
        }[]
      }
      prepare_rhoze_claim_payout: {
        Args: {
          p_claim_id: string
          p_last_valid_block_height: number
          p_signature: string
          p_signed_transaction: string
        }
        Returns: Json
      }
      process_streaks_and_holds: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      process_wallet_change: {
        Args: { _approve: boolean; _note?: string; _request_id: string }
        Returns: undefined
      }
      process_withdrawal: {
        Args: {
          _admin_id: string
          _new_status: string
          _note?: string
          _request_id: string
        }
        Returns: undefined
      }
      project_member_role: {
        Args: { _project_id: string; _user_id: string }
        Returns: string
      }
      purchase_featured_boost: { Args: { _sku: string }; Returns: Json }
      purchase_listing: {
        Args: { _buyer_id: string; _listing_id: string }
        Returns: string
      }
      purchase_verified_pro: { Args: Record<PropertyKey, never>; Returns: Json }
      read_email_batch: {
        Args: { batch_size: number; queue_name: string; vt: number }
        Returns: {
          message: Json
          msg_id: number
          read_ct: number
        }[]
      }
      recompute_tokenize_ready: {
        Args: { _project_id: string }
        Returns: undefined
      }
      record_contribution_proof: {
        Args: { _action_type: string; _metadata?: Json; _reference_id: string }
        Returns: string
      }
      record_crypto_payment: {
        Args: {
          p_amount: number
          p_description: string
          p_payment_method: string
          p_payment_reference: string
          p_type: string
          p_user_id: string
        }
        Returns: undefined
      }
      record_pledge: {
        Args: {
          p_accepted: boolean
          p_agreement_version: string
          p_amount_cad: number
          p_cad_sol_rate: number
          p_pitch_id: string
          p_rate_at: string
          p_reward_tier: string
        }
        Returns: string
      }
      record_proposal_signature_anchor: {
        Args: { _proposal_id: string; _side: string; _tx_signature: string }
        Returns: undefined
      }
      record_rhoze_claim_signature: {
        Args: { p_claim_id: string; p_signature: string }
        Returns: undefined
      }
      record_rhoze_topup: {
        Args: {
          p_amount_cents: number
          p_credits: number
          p_payment_reference: string
          p_user_id: string
        }
        Returns: undefined
      }
      redeem_access_code: { Args: { _code: string }; Returns: boolean }
      redeem_referral_code: { Args: { _code: string }; Returns: Json }
      reject_pending_reward: {
        Args: { _admin_id: string; _note?: string; _reward_id: string }
        Returns: undefined
      }
      reject_work_verification: {
        Args: {
          _changes_requested?: boolean
          _request_id: string
          _review_note: string
        }
        Returns: undefined
      }
      release_milestone_credits: {
        Args: { _approver_id: string; _milestone_id: string }
        Returns: undefined
      }
      replace_collab_splits: {
        Args: { _project_id: string; _splits: Json }
        Returns: undefined
      }
      request_host_payout: {
        Args: {
          _amount: number
          _currency_code: string
          _payout_details?: Json
          _payout_method: string
        }
        Returns: string
      }
      request_stage_review: { Args: { p_goal_id: string }; Returns: undefined }
      request_withdrawal: {
        Args: {
          _amount: number
          _payout_details?: Json
          _payout_method: string
          _user_id: string
        }
        Returns: string
      }
      request_work_unlock: { Args: { _work_id: string }; Returns: Json }
      reserve_rhoze_claim: {
        Args: {
          p_credits: number
          p_request_id: string
          p_user_id: string
          p_wallet_address: string
        }
        Returns: Json
      }
      review_creator_token: {
        Args: { _decision: string; _reason?: string; _token_id: string }
        Returns: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          id: string
          is_primary: boolean
          mint_address: string
          name: string | null
          reject_reason: string | null
          status: string
          ticker: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "creator_tokens"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      review_token_submission: {
        Args: { _approve: boolean; _note?: string; _user_id: string }
        Returns: undefined
      }
      reward_already_granted: {
        Args: { _action_type: string; _reference_id?: string; _user_id: string }
        Returns: boolean
      }
      reward_daily_cap_hit: {
        Args: { _action_type: string; _cap: number; _user_id: string }
        Returns: boolean
      }
      reward_weekly_cap_hit: {
        Args: { _action_type: string; _cap: number; _user_id: string }
        Returns: boolean
      }
      set_collab_splits: {
        Args: { _fee_bps: number; _project_id: string; _splits: Json }
        Returns: undefined
      }
      set_pinned_announcement: {
        Args: { _announcement_id: string }
        Returns: undefined
      }
      set_pitch_seller: {
        Args: { p_enabled: boolean; p_pitch_id: string }
        Returns: boolean
      }
      sign_project_proposal: { Args: { _proposal_id: string }; Returns: Json }
      simulate_coin_trade: {
        Args: { _amount: number; _launch_id: string; _side: string }
        Returns: Json
      }
      submit_work_verification: {
        Args: {
          _applicant_note?: string
          _supporting_urls?: string[]
          _work_id: string
        }
        Returns: string
      }
      swap_rhoze_for_coin: {
        Args: {
          _amount: number
          _creator_fee_bps?: number
          _launch_id: string
          _min_out?: number
          _platform_fee_bps?: number
          _side: string
        }
        Returns: Json
      }
      tick_reward_streak: {
        Args: Record<PropertyKey, never>
        Returns: {
          awarded_bonus: boolean
          last_reward_login: string
          reward_streak: number
        }[]
      }
      touch_user_activity: { Args: { _user_id: string }; Returns: undefined }
      unpin_announcement: {
        Args: { _announcement_id: string }
        Returns: undefined
      }
      update_platform_fee_tiers: {
        Args: { _payload: Json }
        Returns: undefined
      }
      update_underwriting_rules: {
        Args: { _payload: Json }
        Returns: undefined
      }
      update_user_subscription: {
        Args: {
          _description: string
          _payment_method?: string
          _subscription_end: string
          _subscription_start: string
          _tier: string
          _tier_credits_monthly: number
          _user_id: string
        }
        Returns: undefined
      }
      verify_pitch_milestone: {
        Args: {
          p_cad_sol_rate: number
          p_milestone_id: string
          p_proof: string
          p_rate_at: string
        }
        Returns: string
      }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user" | "curator"
      buddy_status: "pending" | "accepted" | "blocked"
      capital_advance_status:
        | "submitted"
        | "under_review"
        | "approved"
        | "funded"
        | "rejected"
        | "cancelled"
      concierge_status:
        | "new"
        | "reviewing"
        | "scoped"
        | "converted"
        | "declined"
        | "closed"
      event_collaborator_role: "co_host" | "manager"
      event_collaborator_status: "pending" | "accepted" | "declined"
      event_purchase_currency: "usd" | "rhoze" | "free"
      event_status: "draft" | "published" | "cancelled" | "completed"
      event_ticket_status:
        | "issued"
        | "checked_in"
        | "refunded"
        | "cancelled"
        | "pending_approval"
        | "declined"
      project_intake_tier: "self_serve" | "matched" | "concierge"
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
    Enums: {
      app_role: ["admin", "moderator", "user", "curator"],
      buddy_status: ["pending", "accepted", "blocked"],
      capital_advance_status: [
        "submitted",
        "under_review",
        "approved",
        "funded",
        "rejected",
        "cancelled",
      ],
      concierge_status: [
        "new",
        "reviewing",
        "scoped",
        "converted",
        "declined",
        "closed",
      ],
      event_collaborator_role: ["co_host", "manager"],
      event_collaborator_status: ["pending", "accepted", "declined"],
      event_purchase_currency: ["usd", "rhoze", "free"],
      event_status: ["draft", "published", "cancelled", "completed"],
      event_ticket_status: [
        "issued",
        "checked_in",
        "refunded",
        "cancelled",
        "pending_approval",
        "declined",
      ],
      project_intake_tier: ["self_serve", "matched", "concierge"],
    },
  },
} as const
