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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      app_notifications: {
        Row: {
          body: string
          created_at: string
          id: string
          kind: string
          read_at: string | null
          subject_id: string | null
          subject_kind: string | null
          title: string
          user_id: string
        }
        Insert: {
          body: string
          created_at?: string
          id?: string
          kind: string
          read_at?: string | null
          subject_id?: string | null
          subject_kind?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          kind?: string
          read_at?: string | null
          subject_id?: string | null
          subject_kind?: string | null
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      avatar_measurement_sets: {
        Row: {
          avatar_profile_id: string | null
          body_measurements_json: Json
          capture_method: string
          confidence: number | null
          created_at: string
          id: string
          measurement_system: string
          provenance_metadata_json: Json
          shape_profile_json: Json
          skin_tone_json: Json
          source_type: string
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          avatar_profile_id?: string | null
          body_measurements_json?: Json
          capture_method?: string
          confidence?: number | null
          created_at?: string
          id?: string
          measurement_system?: string
          provenance_metadata_json?: Json
          shape_profile_json?: Json
          skin_tone_json?: Json
          source_type?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_profile_id?: string | null
          body_measurements_json?: Json
          capture_method?: string
          confidence?: number | null
          created_at?: string
          id?: string
          measurement_system?: string
          provenance_metadata_json?: Json
          shape_profile_json?: Json
          skin_tone_json?: Json
          source_type?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "avatar_measurement_sets_avatar_profile_id_fkey"
            columns: ["avatar_profile_id"]
            isOneToOne: false
            referencedRelation: "avatar_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      avatar_profiles: {
        Row: {
          avatar_storage_path: string | null
          created_at: string
          id: string
          layout_json: Json
          updated_at: string
          user_id: string
        }
        Insert: {
          avatar_storage_path?: string | null
          created_at?: string
          id?: string
          layout_json?: Json
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_storage_path?: string | null
          created_at?: string
          id?: string
          layout_json?: Json
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      collections: {
        Row: {
          created_at: string
          id: string
          kind: string
          name: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          kind?: string
          name: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          name?: string
          user_id?: string
        }
        Relationships: []
      }
      colour_relationships: {
        Row: {
          colour_id_a: string
          colour_id_b: string
          created_at: string
          id: string
          relationship_type: string
          score: number
        }
        Insert: {
          colour_id_a: string
          colour_id_b: string
          created_at?: string
          id?: string
          relationship_type: string
          score: number
        }
        Update: {
          colour_id_a?: string
          colour_id_b?: string
          created_at?: string
          id?: string
          relationship_type?: string
          score?: number
        }
        Relationships: [
          {
            foreignKeyName: "colour_relationships_colour_id_a_fkey"
            columns: ["colour_id_a"]
            isOneToOne: false
            referencedRelation: "colours"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "colour_relationships_colour_id_b_fkey"
            columns: ["colour_id_b"]
            isOneToOne: false
            referencedRelation: "colours"
            referencedColumns: ["id"]
          },
        ]
      }
      colours: {
        Row: {
          created_at: string
          family: string
          hex: string
          id: string
          lab_a: number | null
          lab_b: number | null
          lab_l: number | null
          lch_c: number | null
          lch_h: number | null
          lch_l: number | null
          lightness_band: string | null
          neutral_flag: boolean
          rgb_b: number
          rgb_g: number
          rgb_r: number
          saturation_band: string | null
          undertone: string | null
        }
        Insert: {
          created_at?: string
          family: string
          hex: string
          id?: string
          lab_a?: number | null
          lab_b?: number | null
          lab_l?: number | null
          lch_c?: number | null
          lch_h?: number | null
          lch_l?: number | null
          lightness_band?: string | null
          neutral_flag?: boolean
          rgb_b: number
          rgb_g: number
          rgb_r: number
          saturation_band?: string | null
          undertone?: string | null
        }
        Update: {
          created_at?: string
          family?: string
          hex?: string
          id?: string
          lab_a?: number | null
          lab_b?: number | null
          lab_l?: number | null
          lch_c?: number | null
          lch_h?: number | null
          lch_l?: number | null
          lightness_band?: string | null
          neutral_flag?: boolean
          rgb_b?: number
          rgb_g?: number
          rgb_r?: number
          saturation_band?: string | null
          undertone?: string | null
        }
        Relationships: []
      }
      data_export_requests: {
        Row: {
          id: string
          ready_at: string | null
          requested_at: string
          status: string
          user_id: string
        }
        Insert: {
          id?: string
          ready_at?: string | null
          requested_at?: string
          status?: string
          user_id: string
        }
        Update: {
          id?: string
          ready_at?: string | null
          requested_at?: string
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      garment_3d_assets: {
        Row: {
          asset_type: string
          confidence: number | null
          created_at: string
          file_format: string | null
          garment_id: string
          id: string
          material_profile_json: Json
          physics_profile_json: Json
          renderer_metadata_json: Json
          source_type: string
          status: string
          storage_path: string | null
          updated_at: string
        }
        Insert: {
          asset_type: string
          confidence?: number | null
          created_at?: string
          file_format?: string | null
          garment_id: string
          id?: string
          material_profile_json?: Json
          physics_profile_json?: Json
          renderer_metadata_json?: Json
          source_type?: string
          status?: string
          storage_path?: string | null
          updated_at?: string
        }
        Update: {
          asset_type?: string
          confidence?: number | null
          created_at?: string
          file_format?: string | null
          garment_id?: string
          id?: string
          material_profile_json?: Json
          physics_profile_json?: Json
          renderer_metadata_json?: Json
          source_type?: string
          status?: string
          storage_path?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "garment_3d_assets_garment_id_fkey"
            columns: ["garment_id"]
            isOneToOne: false
            referencedRelation: "garments"
            referencedColumns: ["id"]
          },
        ]
      }
      garment_collections: {
        Row: {
          added_at: string
          collection_id: string
          garment_id: string
        }
        Insert: {
          added_at?: string
          collection_id: string
          garment_id: string
        }
        Update: {
          added_at?: string
          collection_id?: string
          garment_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "garment_collections_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "garment_collections_garment_id_fkey"
            columns: ["garment_id"]
            isOneToOne: false
            referencedRelation: "garments"
            referencedColumns: ["id"]
          },
        ]
      }
      garment_colours: {
        Row: {
          colour_id: string
          created_at: string
          dominance: number
          garment_id: string
          id: string
          is_primary: boolean
        }
        Insert: {
          colour_id: string
          created_at?: string
          dominance: number
          garment_id: string
          id?: string
          is_primary?: boolean
        }
        Update: {
          colour_id?: string
          created_at?: string
          dominance?: number
          garment_id?: string
          id?: string
          is_primary?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "garment_colours_colour_id_fkey"
            columns: ["colour_id"]
            isOneToOne: false
            referencedRelation: "colours"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "garment_colours_garment_id_fkey"
            columns: ["garment_id"]
            isOneToOne: false
            referencedRelation: "garments"
            referencedColumns: ["id"]
          },
        ]
      }
      garment_drafts: {
        Row: {
          confidence: number | null
          created_at: string
          draft_payload_json: Json
          id: string
          source_id: string
          status: string
          user_id: string
        }
        Insert: {
          confidence?: number | null
          created_at?: string
          draft_payload_json: Json
          id?: string
          source_id: string
          status?: string
          user_id: string
        }
        Update: {
          confidence?: number | null
          created_at?: string
          draft_payload_json?: Json
          id?: string
          source_id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "garment_drafts_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "garment_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      garment_images: {
        Row: {
          created_at: string
          garment_id: string
          height: number | null
          id: string
          image_type: string
          storage_path: string
          width: number | null
        }
        Insert: {
          created_at?: string
          garment_id: string
          height?: number | null
          id?: string
          image_type: string
          storage_path: string
          width?: number | null
        }
        Update: {
          created_at?: string
          garment_id?: string
          height?: number | null
          id?: string
          image_type?: string
          storage_path?: string
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "garment_images_garment_id_fkey"
            columns: ["garment_id"]
            isOneToOne: false
            referencedRelation: "garments"
            referencedColumns: ["id"]
          },
        ]
      }
      garment_label_events: {
        Row: {
          bbox: Json | null
          corrected_fields: string[]
          created_at: string
          crop_height: number | null
          crop_path: string | null
          crop_width: number | null
          draft_id: string | null
          event_type: string
          final_brand: string | null
          final_category: string | null
          final_colour: string | null
          final_material: string | null
          final_style: string | null
          final_title: string | null
          garment_id: string | null
          id: string
          model_brand: string | null
          model_category: string | null
          model_colour: string | null
          model_confidence: number | null
          model_field_confidence: Json | null
          model_material: string | null
          model_style: string | null
          source_id: string | null
          source_storage_path: string | null
          user_id: string
        }
        Insert: {
          bbox?: Json | null
          corrected_fields?: string[]
          created_at?: string
          crop_height?: number | null
          crop_path?: string | null
          crop_width?: number | null
          draft_id?: string | null
          event_type: string
          final_brand?: string | null
          final_category?: string | null
          final_colour?: string | null
          final_material?: string | null
          final_style?: string | null
          final_title?: string | null
          garment_id?: string | null
          id?: string
          model_brand?: string | null
          model_category?: string | null
          model_colour?: string | null
          model_confidence?: number | null
          model_field_confidence?: Json | null
          model_material?: string | null
          model_style?: string | null
          source_id?: string | null
          source_storage_path?: string | null
          user_id: string
        }
        Update: {
          bbox?: Json | null
          corrected_fields?: string[]
          created_at?: string
          crop_height?: number | null
          crop_path?: string | null
          crop_width?: number | null
          draft_id?: string | null
          event_type?: string
          final_brand?: string | null
          final_category?: string | null
          final_colour?: string | null
          final_material?: string | null
          final_style?: string | null
          final_title?: string | null
          garment_id?: string | null
          id?: string
          model_brand?: string | null
          model_category?: string | null
          model_colour?: string | null
          model_confidence?: number | null
          model_field_confidence?: Json | null
          model_material?: string | null
          model_style?: string | null
          source_id?: string | null
          source_storage_path?: string | null
          user_id?: string
        }
        Relationships: []
      }
      garment_sources: {
        Row: {
          confidence: number | null
          created_at: string
          garment_id: string | null
          id: string
          original_url: string | null
          parse_status: string
          raw_text: string | null
          source_metadata_json: Json
          source_type: string
          storage_path: string | null
          user_id: string
        }
        Insert: {
          confidence?: number | null
          created_at?: string
          garment_id?: string | null
          id?: string
          original_url?: string | null
          parse_status?: string
          raw_text?: string | null
          source_metadata_json?: Json
          source_type: string
          storage_path?: string | null
          user_id: string
        }
        Update: {
          confidence?: number | null
          created_at?: string
          garment_id?: string | null
          id?: string
          original_url?: string | null
          parse_status?: string
          raw_text?: string | null
          source_metadata_json?: Json
          source_type?: string
          storage_path?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "garment_sources_garment_id_fkey"
            columns: ["garment_id"]
            isOneToOne: false
            referencedRelation: "garments"
            referencedColumns: ["id"]
          },
        ]
      }
      garments: {
        Row: {
          archive_reason: string | null
          archived_at: string | null
          availability: string
          brand: string | null
          category: string
          cost_per_wear: number | null
          created_at: string
          deleted_at: string | null
          description: string | null
          embedding: string | null
          extraction_metadata_json: Json
          favourite_score: number | null
          fit: string | null
          formality_level: string | null
          id: string
          last_worn_at: string | null
          let_go_added_at: string | null
          let_go_estimate_cents: number | null
          let_go_reason: string | null
          material: string | null
          merged_into_id: string | null
          pattern: string | null
          price_source: string | null
          purchase_currency: string | null
          purchase_date: string | null
          purchase_price: number | null
          retailer: string | null
          seasonality: string[]
          seasonally_stored_at: string | null
          size: string | null
          subcategory: string | null
          title: string | null
          updated_at: string
          user_id: string
          versatility_score: number | null
          wardrobe_status: string
          wear_count: number
        }
        Insert: {
          archive_reason?: string | null
          archived_at?: string | null
          availability?: string
          brand?: string | null
          category: string
          cost_per_wear?: number | null
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          embedding?: string | null
          extraction_metadata_json?: Json
          favourite_score?: number | null
          fit?: string | null
          formality_level?: string | null
          id?: string
          last_worn_at?: string | null
          let_go_added_at?: string | null
          let_go_estimate_cents?: number | null
          let_go_reason?: string | null
          material?: string | null
          merged_into_id?: string | null
          pattern?: string | null
          price_source?: string | null
          purchase_currency?: string | null
          purchase_date?: string | null
          purchase_price?: number | null
          retailer?: string | null
          seasonality?: string[]
          seasonally_stored_at?: string | null
          size?: string | null
          subcategory?: string | null
          title?: string | null
          updated_at?: string
          user_id: string
          versatility_score?: number | null
          wardrobe_status?: string
          wear_count?: number
        }
        Update: {
          archive_reason?: string | null
          archived_at?: string | null
          availability?: string
          brand?: string | null
          category?: string
          cost_per_wear?: number | null
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          embedding?: string | null
          extraction_metadata_json?: Json
          favourite_score?: number | null
          fit?: string | null
          formality_level?: string | null
          id?: string
          last_worn_at?: string | null
          let_go_added_at?: string | null
          let_go_estimate_cents?: number | null
          let_go_reason?: string | null
          material?: string | null
          merged_into_id?: string | null
          pattern?: string | null
          price_source?: string | null
          purchase_currency?: string | null
          purchase_date?: string | null
          purchase_price?: number | null
          retailer?: string | null
          seasonality?: string[]
          seasonally_stored_at?: string | null
          size?: string | null
          subcategory?: string | null
          title?: string | null
          updated_at?: string
          user_id?: string
          versatility_score?: number | null
          wardrobe_status?: string
          wear_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "garments_merged_into_id_fkey"
            columns: ["merged_into_id"]
            isOneToOne: false
            referencedRelation: "garments"
            referencedColumns: ["id"]
          },
        ]
      }
      handovers: {
        Row: {
          at: string
          buyer_confirmed: boolean
          completed_at: string | null
          created_at: string
          id: string
          no_show_by: string | null
          no_show_reported_at: string | null
          paid_cents: number | null
          payment_method: string | null
          place_name: string
          place_note: string | null
          place_suburb: string
          proposed_by: string
          seller_confirmed: boolean
          state: string
          thread_id: string
          updated_at: string
        }
        Insert: {
          at: string
          buyer_confirmed?: boolean
          completed_at?: string | null
          created_at?: string
          id?: string
          no_show_by?: string | null
          no_show_reported_at?: string | null
          paid_cents?: number | null
          payment_method?: string | null
          place_name: string
          place_note?: string | null
          place_suburb: string
          proposed_by: string
          seller_confirmed?: boolean
          state?: string
          thread_id: string
          updated_at?: string
        }
        Update: {
          at?: string
          buyer_confirmed?: boolean
          completed_at?: string | null
          created_at?: string
          id?: string
          no_show_by?: string | null
          no_show_reported_at?: string | null
          paid_cents?: number | null
          payment_method?: string | null
          place_name?: string
          place_note?: string | null
          place_suburb?: string
          proposed_by?: string
          seller_confirmed?: boolean
          state?: string
          thread_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "handovers_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "threads"
            referencedColumns: ["id"]
          },
        ]
      }
      identity_checks: {
        Row: {
          consent_version: string
          consented_at: string
          decided_at: string | null
          failure_reason: string | null
          mode: string
          provider: string
          provider_reference: string
          status: string
          user_id: string
        }
        Insert: {
          consent_version: string
          consented_at?: string
          decided_at?: string | null
          failure_reason?: string | null
          mode: string
          provider?: string
          provider_reference: string
          status?: string
          user_id: string
        }
        Update: {
          consent_version?: string
          consented_at?: string
          decided_at?: string | null
          failure_reason?: string | null
          mode?: string
          provider?: string
          provider_reference?: string
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      listing_report_decisions: {
        Row: {
          decided_at: string
          decided_by: string | null
          id: string
          listing_id: string
          outcome: string
        }
        Insert: {
          decided_at?: string
          decided_by?: string | null
          id?: string
          listing_id: string
          outcome: string
        }
        Update: {
          decided_at?: string
          decided_by?: string | null
          id?: string
          listing_id?: string
          outcome?: string
        }
        Relationships: [
          {
            foreignKeyName: "listing_report_decisions_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "local_listings"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_reports: {
        Row: {
          created_at: string
          decision_id: string | null
          id: string
          listing_id: string
          reason: string
          reporter_id: string
        }
        Insert: {
          created_at?: string
          decision_id?: string | null
          id?: string
          listing_id: string
          reason: string
          reporter_id: string
        }
        Update: {
          created_at?: string
          decision_id?: string | null
          id?: string
          listing_id?: string
          reason?: string
          reporter_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "listing_reports_decision_id_fkey"
            columns: ["decision_id"]
            isOneToOne: false
            referencedRelation: "listing_report_decisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "listing_reports_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "local_listings"
            referencedColumns: ["id"]
          },
        ]
      }
      local_listings: {
        Row: {
          agreed_price_cents: number | null
          ask_cents: number
          blocked_reason: string | null
          brand: string | null
          category: string
          condition: string | null
          created_at: string
          currency: string
          description: string
          id: string
          lat: number
          listed_at: string | null
          lng: number
          negotiable: boolean
          photo_uris: string[]
          photos_required: number
          piece_id: string | null
          reserved_for_thread_id: string | null
          saves: number
          seller_id: string
          show_wear_count: boolean
          size: string | null
          sold_at: string | null
          sold_for_cents: number | null
          status: string
          subcategory: string | null
          suburb: string
          title: string | null
          updated_at: string
          views: number
          wear_count_at_listing: number | null
        }
        Insert: {
          agreed_price_cents?: number | null
          ask_cents: number
          blocked_reason?: string | null
          brand?: string | null
          category: string
          condition?: string | null
          created_at?: string
          currency?: string
          description?: string
          id?: string
          lat: number
          listed_at?: string | null
          lng: number
          negotiable?: boolean
          photo_uris?: string[]
          photos_required?: number
          piece_id?: string | null
          reserved_for_thread_id?: string | null
          saves?: number
          seller_id: string
          show_wear_count?: boolean
          size?: string | null
          sold_at?: string | null
          sold_for_cents?: number | null
          status?: string
          subcategory?: string | null
          suburb: string
          title?: string | null
          updated_at?: string
          views?: number
          wear_count_at_listing?: number | null
        }
        Update: {
          agreed_price_cents?: number | null
          ask_cents?: number
          blocked_reason?: string | null
          brand?: string | null
          category?: string
          condition?: string | null
          created_at?: string
          currency?: string
          description?: string
          id?: string
          lat?: number
          listed_at?: string | null
          lng?: number
          negotiable?: boolean
          photo_uris?: string[]
          photos_required?: number
          piece_id?: string | null
          reserved_for_thread_id?: string | null
          saves?: number
          seller_id?: string
          show_wear_count?: boolean
          size?: string | null
          sold_at?: string | null
          sold_for_cents?: number | null
          status?: string
          subcategory?: string | null
          suburb?: string
          title?: string | null
          updated_at?: string
          views?: number
          wear_count_at_listing?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "local_listings_piece_id_fkey"
            columns: ["piece_id"]
            isOneToOne: false
            referencedRelation: "garments"
            referencedColumns: ["id"]
          },
        ]
      }
      lookbook_entries: {
        Row: {
          aesthetic_tags: string[]
          bought_garment_id: string | null
          category: string | null
          colour_family: string | null
          created_at: string
          currency: string
          description: string | null
          id: string
          image_path: string | null
          occasion_tags: string[]
          original_price_cents: number | null
          price_cents: number | null
          resolved_state: string
          size: string | null
          source_type: string
          source_url: string | null
          title: string | null
          user_id: string
          watch_price: boolean
        }
        Insert: {
          aesthetic_tags?: string[]
          bought_garment_id?: string | null
          category?: string | null
          colour_family?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          id?: string
          image_path?: string | null
          occasion_tags?: string[]
          original_price_cents?: number | null
          price_cents?: number | null
          resolved_state?: string
          size?: string | null
          source_type: string
          source_url?: string | null
          title?: string | null
          user_id: string
          watch_price?: boolean
        }
        Update: {
          aesthetic_tags?: string[]
          bought_garment_id?: string | null
          category?: string | null
          colour_family?: string | null
          created_at?: string
          currency?: string
          description?: string | null
          id?: string
          image_path?: string | null
          occasion_tags?: string[]
          original_price_cents?: number | null
          price_cents?: number | null
          resolved_state?: string
          size?: string | null
          source_type?: string
          source_url?: string | null
          title?: string | null
          user_id?: string
          watch_price?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "lookbook_entries_bought_garment_id_fkey"
            columns: ["bought_garment_id"]
            isOneToOne: false
            referencedRelation: "garments"
            referencedColumns: ["id"]
          },
        ]
      }
      lookbook_items: {
        Row: {
          created_at: string
          desired_item_json: Json | null
          garment_id: string | null
          id: string
          lookbook_entry_id: string
          role: string | null
        }
        Insert: {
          created_at?: string
          desired_item_json?: Json | null
          garment_id?: string | null
          id?: string
          lookbook_entry_id: string
          role?: string | null
        }
        Update: {
          created_at?: string
          desired_item_json?: Json | null
          garment_id?: string | null
          id?: string
          lookbook_entry_id?: string
          role?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lookbook_items_garment_id_fkey"
            columns: ["garment_id"]
            isOneToOne: false
            referencedRelation: "garments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lookbook_items_lookbook_entry_id_fkey"
            columns: ["lookbook_entry_id"]
            isOneToOne: false
            referencedRelation: "lookbook_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          body: string
          id: string
          idempotency_key: string | null
          kind: string
          offer_cents: number | null
          offer_status: string | null
          read_at: string | null
          sender_id: string
          sent_at: string
          thread_id: string
        }
        Insert: {
          body?: string
          id?: string
          idempotency_key?: string | null
          kind?: string
          offer_cents?: number | null
          offer_status?: string | null
          read_at?: string | null
          sender_id: string
          sent_at?: string
          thread_id: string
        }
        Update: {
          body?: string
          id?: string
          idempotency_key?: string | null
          kind?: string
          offer_cents?: number | null
          offer_status?: string | null
          read_at?: string | null
          sender_id?: string
          sent_at?: string
          thread_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "threads"
            referencedColumns: ["id"]
          },
        ]
      }
      occasion_profiles: {
        Row: {
          constraints_json: Json
          created_at: string
          id: string
          label: string
          user_id: string | null
        }
        Insert: {
          constraints_json?: Json
          created_at?: string
          id?: string
          label: string
          user_id?: string | null
        }
        Update: {
          constraints_json?: Json
          created_at?: string
          id?: string
          label?: string
          user_id?: string | null
        }
        Relationships: []
      }
      outfit_items: {
        Row: {
          created_at: string
          garment_id: string
          id: string
          outfit_id: string
          placement_rotation: number | null
          placement_scale: number | null
          placement_x: number | null
          placement_y: number | null
          placement_z: number | null
          role: string
        }
        Insert: {
          created_at?: string
          garment_id: string
          id?: string
          outfit_id: string
          placement_rotation?: number | null
          placement_scale?: number | null
          placement_x?: number | null
          placement_y?: number | null
          placement_z?: number | null
          role: string
        }
        Update: {
          created_at?: string
          garment_id?: string
          id?: string
          outfit_id?: string
          placement_rotation?: number | null
          placement_scale?: number | null
          placement_x?: number | null
          placement_y?: number | null
          placement_z?: number | null
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "outfit_items_garment_id_fkey"
            columns: ["garment_id"]
            isOneToOne: false
            referencedRelation: "garments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "outfit_items_outfit_id_fkey"
            columns: ["outfit_id"]
            isOneToOne: false
            referencedRelation: "outfits"
            referencedColumns: ["id"]
          },
        ]
      }
      outfits: {
        Row: {
          created_at: string
          dress_code: string | null
          explanation: string | null
          explanation_json: Json
          id: string
          occasion: string | null
          planned_for: string | null
          source_type: string
          title: string | null
          user_id: string
          weather_context_json: Json
        }
        Insert: {
          created_at?: string
          dress_code?: string | null
          explanation?: string | null
          explanation_json?: Json
          id?: string
          occasion?: string | null
          planned_for?: string | null
          source_type?: string
          title?: string | null
          user_id: string
          weather_context_json?: Json
        }
        Update: {
          created_at?: string
          dress_code?: string | null
          explanation?: string | null
          explanation_json?: Json
          id?: string
          occasion?: string | null
          planned_for?: string | null
          source_type?: string
          title?: string | null
          user_id?: string
          weather_context_json?: Json
        }
        Relationships: []
      }
      processing_jobs: {
        Row: {
          created_at: string
          done_count: number
          draft_ids: string[]
          error_message: string | null
          id: string
          input_payload_json: Json
          job_type: string
          result_payload_json: Json
          status: string
          target_id: string | null
          target_table: string | null
          total_count: number
          updated_at: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          done_count?: number
          draft_ids?: string[]
          error_message?: string | null
          id?: string
          input_payload_json?: Json
          job_type: string
          result_payload_json?: Json
          status: string
          target_id?: string | null
          target_table?: string | null
          total_count?: number
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          done_count?: number
          draft_ids?: string[]
          error_message?: string | null
          id?: string
          input_payload_json?: Json
          job_type?: string
          result_payload_json?: Json
          status?: string
          target_id?: string | null
          target_table?: string | null
          total_count?: number
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          age_confirmed_at: string | null
          age_declined_at: string | null
          bottoms_size: string | null
          bottoms_size_system: string
          created_at: string
          email_alerts: boolean
          height_cm: number | null
          local_name: string | null
          local_safety_brief_seen_at: string | null
          onboarding_completed_at: string | null
          one_size_either_way: boolean
          radius_km: number
          shoes_size: string | null
          shoes_size_system: string
          show_suburb: boolean
          show_wear_count: boolean
          suburb: string | null
          suburb_lat: number | null
          suburb_lng: number | null
          tops_size: string | null
          tops_size_system: string
          updated_at: string
          user_id: string
        }
        Insert: {
          age_confirmed_at?: string | null
          age_declined_at?: string | null
          bottoms_size?: string | null
          bottoms_size_system?: string
          created_at?: string
          email_alerts?: boolean
          height_cm?: number | null
          local_name?: string | null
          local_safety_brief_seen_at?: string | null
          onboarding_completed_at?: string | null
          one_size_either_way?: boolean
          radius_km?: number
          shoes_size?: string | null
          shoes_size_system?: string
          show_suburb?: boolean
          show_wear_count?: boolean
          suburb?: string | null
          suburb_lat?: number | null
          suburb_lng?: number | null
          tops_size?: string | null
          tops_size_system?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          age_confirmed_at?: string | null
          age_declined_at?: string | null
          bottoms_size?: string | null
          bottoms_size_system?: string
          created_at?: string
          email_alerts?: boolean
          height_cm?: number | null
          local_name?: string | null
          local_safety_brief_seen_at?: string | null
          onboarding_completed_at?: string | null
          one_size_either_way?: boolean
          radius_km?: number
          shoes_size?: string | null
          shoes_size_system?: string
          show_suburb?: boolean
          show_wear_count?: boolean
          suburb?: string | null
          suburb_lat?: number | null
          suburb_lng?: number | null
          tops_size?: string | null
          tops_size_system?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      style_rules: {
        Row: {
          active: boolean
          constraint_type: string
          created_at: string
          explanation: string | null
          id: string
          object_type: string
          object_value: string
          predicate: string
          rule_scope: string
          rule_type: string
          subject_type: string
          subject_value: string
          user_id: string | null
          weight: number
        }
        Insert: {
          active?: boolean
          constraint_type?: string
          created_at?: string
          explanation?: string | null
          id?: string
          object_type: string
          object_value: string
          predicate: string
          rule_scope?: string
          rule_type: string
          subject_type: string
          subject_value: string
          user_id?: string | null
          weight?: number
        }
        Update: {
          active?: boolean
          constraint_type?: string
          created_at?: string
          explanation?: string | null
          id?: string
          object_type?: string
          object_value?: string
          predicate?: string
          rule_scope?: string
          rule_type?: string
          subject_type?: string
          subject_value?: string
          user_id?: string | null
          weight?: number
        }
        Relationships: []
      }
      threads: {
        Row: {
          buyer_id: string
          created_at: string
          id: string
          last_message_at: string
          listing_id: string
          seller_id: string
          state: string
        }
        Insert: {
          buyer_id: string
          created_at?: string
          id?: string
          last_message_at?: string
          listing_id: string
          seller_id: string
          state?: string
        }
        Update: {
          buyer_id?: string
          created_at?: string
          id?: string
          last_message_at?: string
          listing_id?: string
          seller_id?: string
          state?: string
        }
        Relationships: [
          {
            foreignKeyName: "threads_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "local_listings"
            referencedColumns: ["id"]
          },
        ]
      }
      trend_colours: {
        Row: {
          canonical_hex: string
          canonical_lab: Json | null
          canonical_lch: Json | null
          canonical_rgb: Json
          colour_id: string | null
          created_at: string
          family: string | null
          id: string
          importance_score: number | null
          lightness_band: string | null
          observed_at: string | null
          saturation_band: string | null
          source_label: string | null
          source_name: string
          source_url: string | null
          trend_signal_id: string
          undertone: string | null
        }
        Insert: {
          canonical_hex: string
          canonical_lab?: Json | null
          canonical_lch?: Json | null
          canonical_rgb: Json
          colour_id?: string | null
          created_at?: string
          family?: string | null
          id?: string
          importance_score?: number | null
          lightness_band?: string | null
          observed_at?: string | null
          saturation_band?: string | null
          source_label?: string | null
          source_name: string
          source_url?: string | null
          trend_signal_id: string
          undertone?: string | null
        }
        Update: {
          canonical_hex?: string
          canonical_lab?: Json | null
          canonical_lch?: Json | null
          canonical_rgb?: Json
          colour_id?: string | null
          created_at?: string
          family?: string | null
          id?: string
          importance_score?: number | null
          lightness_band?: string | null
          observed_at?: string | null
          saturation_band?: string | null
          source_label?: string | null
          source_name?: string
          source_url?: string | null
          trend_signal_id?: string
          undertone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "trend_colours_colour_id_fkey"
            columns: ["colour_id"]
            isOneToOne: false
            referencedRelation: "colours"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trend_colours_trend_signal_id_fkey"
            columns: ["trend_signal_id"]
            isOneToOne: false
            referencedRelation: "trend_signals"
            referencedColumns: ["id"]
          },
        ]
      }
      trend_entities: {
        Row: {
          brand: string | null
          created_at: string
          entity_type: string
          first_seen_at: string | null
          id: string
          label: string
          last_seen_at: string | null
          metadata_json: Json
          normalized_label: string
          source_count: number
          trend_signal_id: string
        }
        Insert: {
          brand?: string | null
          created_at?: string
          entity_type: string
          first_seen_at?: string | null
          id?: string
          label: string
          last_seen_at?: string | null
          metadata_json?: Json
          normalized_label: string
          source_count?: number
          trend_signal_id: string
        }
        Update: {
          brand?: string | null
          created_at?: string
          entity_type?: string
          first_seen_at?: string | null
          id?: string
          label?: string
          last_seen_at?: string | null
          metadata_json?: Json
          normalized_label?: string
          source_count?: number
          trend_signal_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trend_entities_trend_signal_id_fkey"
            columns: ["trend_signal_id"]
            isOneToOne: false
            referencedRelation: "trend_signals"
            referencedColumns: ["id"]
          },
        ]
      }
      trend_ingestion_jobs: {
        Row: {
          completed_at: string | null
          id: string
          job_type: string
          metadata_json: Json
          started_at: string
          status: string
        }
        Insert: {
          completed_at?: string | null
          id?: string
          job_type: string
          metadata_json?: Json
          started_at?: string
          status: string
        }
        Update: {
          completed_at?: string | null
          id?: string
          job_type?: string
          metadata_json?: Json
          started_at?: string
          status?: string
        }
        Relationships: []
      }
      trend_people: {
        Row: {
          first_seen_at: string
          id: string
          last_seen_at: string
          mention_count: number
          name: string
        }
        Insert: {
          first_seen_at?: string
          id?: string
          last_seen_at?: string
          mention_count?: number
          name: string
        }
        Update: {
          first_seen_at?: string
          id?: string
          last_seen_at?: string
          mention_count?: number
          name?: string
        }
        Relationships: []
      }
      trend_signal_metrics: {
        Row: {
          commerce_signal: number | null
          composite_score: number | null
          confidence: number | null
          created_at: string
          editorial_mentions: number
          editorial_source_count: number
          entity_count: number
          id: string
          metric_date: string
          resale_signal: number | null
          retailer_count: number
          runway_signal: number | null
          search_interest: number | null
          search_velocity: number | null
          status: string | null
          trend_signal_id: string
        }
        Insert: {
          commerce_signal?: number | null
          composite_score?: number | null
          confidence?: number | null
          created_at?: string
          editorial_mentions?: number
          editorial_source_count?: number
          entity_count?: number
          id?: string
          metric_date: string
          resale_signal?: number | null
          retailer_count?: number
          runway_signal?: number | null
          search_interest?: number | null
          search_velocity?: number | null
          status?: string | null
          trend_signal_id: string
        }
        Update: {
          commerce_signal?: number | null
          composite_score?: number | null
          confidence?: number | null
          created_at?: string
          editorial_mentions?: number
          editorial_source_count?: number
          entity_count?: number
          id?: string
          metric_date?: string
          resale_signal?: number | null
          retailer_count?: number
          runway_signal?: number | null
          search_interest?: number | null
          search_velocity?: number | null
          status?: string | null
          trend_signal_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trend_signal_metrics_trend_signal_id_fkey"
            columns: ["trend_signal_id"]
            isOneToOne: false
            referencedRelation: "trend_signals"
            referencedColumns: ["id"]
          },
        ]
      }
      trend_signal_sources: {
        Row: {
          created_at: string
          evidence_json: Json
          id: string
          trend_signal_id: string
          trend_source_id: string
        }
        Insert: {
          created_at?: string
          evidence_json?: Json
          id?: string
          trend_signal_id: string
          trend_source_id: string
        }
        Update: {
          created_at?: string
          evidence_json?: Json
          id?: string
          trend_signal_id?: string
          trend_source_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trend_signal_sources_trend_signal_id_fkey"
            columns: ["trend_signal_id"]
            isOneToOne: false
            referencedRelation: "trend_signals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trend_signal_sources_trend_source_id_fkey"
            columns: ["trend_source_id"]
            isOneToOne: false
            referencedRelation: "trend_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      trend_signals: {
        Row: {
          authority_score: number | null
          canonical_label: string | null
          confidence_score: number | null
          created_at: string
          embedding: string | null
          family: string | null
          first_seen_at: string | null
          house_attribution: string[] | null
          id: string
          label: string
          last_seen_at: string | null
          micro_signal: string | null
          normalized_attributes_json: Json
          person_attribution: string[] | null
          recency_score: number | null
          region: string | null
          score_30d_delta: number | null
          season: string | null
          source_count: number
          subfamily: string | null
          trend_confidence: number | null
          trend_status: string | null
          trend_type: string
          vertical: string | null
          year: number | null
        }
        Insert: {
          authority_score?: number | null
          canonical_label?: string | null
          confidence_score?: number | null
          created_at?: string
          embedding?: string | null
          family?: string | null
          first_seen_at?: string | null
          house_attribution?: string[] | null
          id?: string
          label: string
          last_seen_at?: string | null
          micro_signal?: string | null
          normalized_attributes_json?: Json
          person_attribution?: string[] | null
          recency_score?: number | null
          region?: string | null
          score_30d_delta?: number | null
          season?: string | null
          source_count?: number
          subfamily?: string | null
          trend_confidence?: number | null
          trend_status?: string | null
          trend_type: string
          vertical?: string | null
          year?: number | null
        }
        Update: {
          authority_score?: number | null
          canonical_label?: string | null
          confidence_score?: number | null
          created_at?: string
          embedding?: string | null
          family?: string | null
          first_seen_at?: string | null
          house_attribution?: string[] | null
          id?: string
          label?: string
          last_seen_at?: string | null
          micro_signal?: string | null
          normalized_attributes_json?: Json
          person_attribution?: string[] | null
          recency_score?: number | null
          region?: string | null
          score_30d_delta?: number | null
          season?: string | null
          source_count?: number
          subfamily?: string | null
          trend_confidence?: number | null
          trend_status?: string | null
          trend_type?: string
          vertical?: string | null
          year?: number | null
        }
        Relationships: []
      }
      trend_sources: {
        Row: {
          author: string | null
          id: string
          ingestion_timestamp: string
          publish_date: string | null
          raw_text_excerpt: string | null
          region: string | null
          season: string | null
          source_name: string
          source_type: string
          source_url: string
          title: string
        }
        Insert: {
          author?: string | null
          id?: string
          ingestion_timestamp?: string
          publish_date?: string | null
          raw_text_excerpt?: string | null
          region?: string | null
          season?: string | null
          source_name: string
          source_type: string
          source_url: string
          title: string
        }
        Update: {
          author?: string | null
          id?: string
          ingestion_timestamp?: string
          publish_date?: string | null
          raw_text_excerpt?: string | null
          region?: string | null
          season?: string | null
          source_name?: string
          source_type?: string
          source_url?: string
          title?: string
        }
        Relationships: []
      }
      trend_stories: {
        Row: {
          attributed_houses: string[]
          attributed_people: string[]
          confidence_score: number | null
          created_at: string
          dominant_type: string | null
          framing: string | null
          headline: string
          id: string
          momentum_label: string | null
          refreshed_at: string
          signal_ids: string[]
          status: string | null
        }
        Insert: {
          attributed_houses?: string[]
          attributed_people?: string[]
          confidence_score?: number | null
          created_at?: string
          dominant_type?: string | null
          framing?: string | null
          headline: string
          id?: string
          momentum_label?: string | null
          refreshed_at?: string
          signal_ids?: string[]
          status?: string | null
        }
        Update: {
          attributed_houses?: string[]
          attributed_people?: string[]
          confidence_score?: number | null
          created_at?: string
          dominant_type?: string | null
          framing?: string | null
          headline?: string
          id?: string
          momentum_label?: string | null
          refreshed_at?: string
          signal_ids?: string[]
          status?: string | null
        }
        Relationships: []
      }
      under_18_findings: {
        Row: {
          found_at: string
          mode: string
          user_id: string
        }
        Insert: {
          found_at?: string
          mode: string
          user_id: string
        }
        Update: {
          found_at?: string
          mode?: string
          user_id?: string
        }
        Relationships: []
      }
      user_blocks: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
          id: string
        }
        Insert: {
          blocked_id: string
          blocker_id: string
          created_at?: string
          id?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
          id?: string
        }
        Relationships: []
      }
      user_entitlements: {
        Row: {
          billing_customer_id: string | null
          billing_provider: string | null
          billing_status: string | null
          billing_subscription_id: string | null
          created_at: string
          feature_labels_enabled: boolean
          outfit_decomposition_enabled: boolean
          plan_tier: string
          product_url_ingestion_enabled: boolean
          receipt_ocr_enabled: boolean
          updated_at: string
          user_id: string
        }
        Insert: {
          billing_customer_id?: string | null
          billing_provider?: string | null
          billing_status?: string | null
          billing_subscription_id?: string | null
          created_at?: string
          feature_labels_enabled?: boolean
          outfit_decomposition_enabled?: boolean
          plan_tier?: string
          product_url_ingestion_enabled?: boolean
          receipt_ocr_enabled?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          billing_customer_id?: string | null
          billing_provider?: string | null
          billing_status?: string | null
          billing_subscription_id?: string | null
          created_at?: string
          feature_labels_enabled?: boolean
          outfit_decomposition_enabled?: boolean
          plan_tier?: string
          product_url_ingestion_enabled?: boolean
          receipt_ocr_enabled?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_trend_matches: {
        Row: {
          created_at: string
          id: string
          match_type: string
          reasoning_json: Json
          score: number
          story_id: string | null
          trend_signal_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          match_type: string
          reasoning_json?: Json
          score: number
          story_id?: string | null
          trend_signal_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          match_type?: string
          reasoning_json?: Json
          score?: number
          story_id?: string | null
          trend_signal_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_trend_matches_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "trend_stories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_trend_matches_trend_signal_id_fkey"
            columns: ["trend_signal_id"]
            isOneToOne: false
            referencedRelation: "trend_signals"
            referencedColumns: ["id"]
          },
        ]
      }
      trend_follows: {
        Row: {
          created_at: string
          id: string
          trend_signal_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          trend_signal_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          trend_signal_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trend_follows_trend_signal_id_fkey"
            columns: ["trend_signal_id"]
            isOneToOne: false
            referencedRelation: "trend_signals"
            referencedColumns: ["id"]
          },
        ]
      }
      wear_events: {
        Row: {
          created_at: string
          garment_id: string
          id: string
          notes: string | null
          occasion: string | null
          outfit_id: string | null
          photo_storage_path: string | null
          user_id: string
          worn_at: string
        }
        Insert: {
          created_at?: string
          garment_id: string
          id?: string
          notes?: string | null
          occasion?: string | null
          outfit_id?: string | null
          photo_storage_path?: string | null
          user_id: string
          worn_at?: string
        }
        Update: {
          created_at?: string
          garment_id?: string
          id?: string
          notes?: string | null
          occasion?: string | null
          outfit_id?: string | null
          photo_storage_path?: string | null
          user_id?: string
          worn_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "wear_events_garment_id_fkey"
            columns: ["garment_id"]
            isOneToOne: false
            referencedRelation: "garments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wear_events_outfit_id_fkey"
            columns: ["outfit_id"]
            isOneToOne: false
            referencedRelation: "outfits"
            referencedColumns: ["id"]
          },
        ]
      }
      weather_snapshots: {
        Row: {
          conditions: string | null
          created_at: string
          id: string
          location_key: string
          precipitation_chance: number | null
          temp_max: number | null
          temp_min: number | null
          user_id: string | null
          weather_date: string
        }
        Insert: {
          conditions?: string | null
          created_at?: string
          id?: string
          location_key: string
          precipitation_chance?: number | null
          temp_max?: number | null
          temp_min?: number | null
          user_id?: string | null
          weather_date: string
        }
        Update: {
          conditions?: string | null
          created_at?: string
          id?: string
          location_key?: string
          precipitation_chance?: number | null
          temp_max?: number | null
          temp_min?: number | null
          user_id?: string | null
          weather_date?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      begin_identity_check: {
        Args: {
          p_consent_version: string
          p_mode: string
          p_reference: string
        }
        Returns: undefined
      }
      block_user: { Args: { p_user_id: string }; Returns: undefined }
      cancel_handover: { Args: { p_handover_id: string }; Returns: undefined }
      claim_email_alerts: {
        Args: { p_limit?: number }
        Returns: {
          email: string
          event: string
          id: string
          is_seller: boolean
          offer_cents: number | null
          piece_title: string
          thread_id: string
        }[]
      }
      confirm_handover: {
        Args: {
          p_handover_id: string
          p_paid_cents: number | null
          p_payment_method: string | null
        }
        Returns: string
      }
      finish_email_alert: { Args: { p_id: string; p_outcome: string }; Returns: undefined }
      get_blocked_user_names: {
        Args: { p_user_ids: string[] }
        Returns: {
          local_name: string
          user_id: string
        }[]
      }
      decide_listing_report: {
        Args: { p_decided_by: string; p_outcome: string; p_report_id: string }
        Returns: string
      }
      get_listing_private_details: {
        Args: { p_listing_ids: string[] }
        Returns: {
          agreed_price_cents: number | null
          listing_id: string
          removed_after_report: boolean
          sold_for_cents: number | null
          wear_count_at_listing: number | null
        }[]
      }
      get_public_seller: {
        Args: { p_user_id: string }
        Returns: {
          completed_handovers: number
          id_check_mode: string | null
          id_checked_on: string | null
          local_name: string | null
          member_since: string
          no_shows: number
          suburb: string | null
          user_id: string
        }[]
      }
      increment_local_listing_views: {
        Args: { listing_id: string }
        Returns: undefined
      }
      is_global_rule: { Args: { rule_scope: string }; Returns: boolean }
      list_listing_reports: {
        Args: { p_closed?: boolean; p_limit?: number; p_offset?: number }
        Returns: Json
      }
      list_my_listings: {
        Args: { p_limit?: number; p_offset?: number; p_statuses?: string[] | null }
        Returns: Json
      }
      list_my_threads: {
        Args: never
        Returns: {
          ask_cents: number
          counterpart_id: string
          counterpart_name: string | null
          id: string
          last_message_at: string
          last_message_body: string | null
          listing_id: string
          listing_photo: string | null
          listing_status: string
          listing_title: string
          my_role: string
          state: string
          unread_count: number
        }[]
      }
      make_offer: {
        Args: {
          p_body: string | null
          p_idempotency_key?: string | null
          p_offer_cents: number
          p_thread_id: string
        }
        Returns: string
      }
      mark_thread_read: { Args: { p_thread_id: string }; Returns: number }
      match_garments_by_embedding: {
        Args: {
          match_count?: number
          match_threshold?: number
          match_user_id: string
          query_embedding: string
        }
        Returns: {
          category: string
          id: string
          similarity: number
          title: string
        }[]
      }
      match_trend_signals: {
        Args: {
          match_count?: number
          match_threshold?: number
          query_embedding: string
        }
        Returns: {
          authority_score: number
          confidence_score: number
          id: string
          label: string
          last_seen_at: string
          normalized_attributes_json: Json
          region: string
          season: string
          similarity: number
          source_count: number
          trend_type: string
          year: number
        }[]
      }
      nearby_listings: {
        Args: {
          category_filter?: string
          max_price_cents?: number
          page_limit?: number
          page_offset?: number
          radius_km?: number
          size_filter?: string
          sort_key?: string
          suburb_filter?: string
          viewer_lat: number
          viewer_lng: number
        }
        Returns: Json
      }
      price_comparables: {
        Args: {
          p_brand: string | null
          p_category: string
          p_subcategory: string | null
        }
        Returns: {
          brand: string | null
          condition: string | null
          kind: string
          listed_on: string
          price_cents: number
        }[]
      }
      propose_handover: {
        Args: {
          p_at: string
          p_place_name: string
          p_place_note: string | null
          p_place_suburb: string
          p_thread_id: string
        }
        Returns: string
      }
      recalculate_garment_cost_per_wear: {
        Args: { p_garment_id: string }
        Returns: undefined
      }
      record_identity_check: {
        Args: {
          p_failure_reason: string | null
          p_mode: string
          p_reference: string
          p_status: string
          p_user_id: string
        }
        Returns: boolean
      }
      release_reservation: { Args: { p_thread_id: string }; Returns: undefined }
      remove_identity_check: { Args: Record<string, never>; Returns: undefined }
      report_no_show: { Args: { p_handover_id: string }; Returns: undefined }
      reschedule_handover: {
        Args: {
          p_at: string
          p_handover_id: string
          p_place_name: string
          p_place_note: string | null
          p_place_suburb: string
        }
        Returns: string
      }
      respond_to_handover: {
        Args: { p_handover_id: string; p_response: string }
        Returns: undefined
      }
      respond_to_offer: {
        Args: { p_message_id: string; p_response: string }
        Returns: undefined
      }
      send_thread_message: {
        Args: { p_body: string; p_idempotency_key?: string | null; p_thread_id: string }
        Returns: string
      }
      start_thread: {
        Args: {
          p_idempotency_key?: string | null
          p_listing_id: string
          p_message: string | null
          p_offer_cents?: number | null
        }
        Returns: string
      }
      turn_off_email_alerts: { Args: { p_alert_id: string }; Returns: boolean }
      unblock_user: { Args: { p_user_id: string }; Returns: undefined }
      withdraw_local_listing: {
        Args: { p_listing_id: string }
        Returns: undefined
      }
      withdraw_offer: { Args: { p_message_id: string }; Returns: undefined }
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
