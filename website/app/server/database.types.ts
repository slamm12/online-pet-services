
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "blocks": {
                  Row: {
                    "branch_id": string,"created_at": string,"ends_at": string,"id": string,"reason": string,"repeats": string,"starts_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id": string,"created_at"?: string,"ends_at": string,"id"?: string,"reason"?: string,"repeats"?: string,"starts_at": string
                  }
                  Update: {
                    "branch_id"?: string,"created_at"?: string,"ends_at"?: string,"id"?: string,"reason"?: string,"repeats"?: string,"starts_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "blocks_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    }
                  ]
                },"bookings": {
                  Row: {
                    "agreed_at": string | null,"amount": number,"branch_id": string,"consent_at": string | null,"created_at": string,"customer_email": string,"customer_mobile": string,"customer_name": string,"id": string,"paid_at": string | null,"promo_amount": number | null,"promo_code": string,"promo_percent": number | null,"reference": string | null,"source": string,"token": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agreed_at"?: string | null,"amount"?: number,"branch_id": string,"consent_at"?: string | null,"created_at"?: string,"customer_email"?: string,"customer_mobile"?: string,"customer_name"?: string,"id"?: string,"paid_at"?: string | null,"promo_amount"?: number | null,"promo_code"?: string,"promo_percent"?: number | null,"reference"?: string | null,"source": string,"token"?: string
                  }
                  Update: {
                    "agreed_at"?: string | null,"amount"?: number,"branch_id"?: string,"consent_at"?: string | null,"created_at"?: string,"customer_email"?: string,"customer_mobile"?: string,"customer_name"?: string,"id"?: string,"paid_at"?: string | null,"promo_amount"?: number | null,"promo_code"?: string,"promo_percent"?: number | null,"reference"?: string | null,"source"?: string,"token"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "bookings_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    }
                  ]
                },"branches": {
                  Row: {
                    "accepts": string,"address": string,"ahead_days": number,"allow_biters": boolean,"big_minutes": number,"capacity": number,"clean_minutes": number,"created_at": string,"cutoff_hours": number,"disclaimer": string,"email_message": string,"facebook": string,"heavy_minutes": number,"hours": NonNullable<Json>,"id": string,"info": string,"kg_big": number,"kg_max": number | null,"kg_small": number,"lead_hours": number,"map_url": string,"moves": string,"name": string,"needs_card": boolean,"notice_email": string,"phone": string,"photos": (string)[],"shop_id": string,"slug": string,"some_minutes": number,"xl_minutes": number
                  }
                  ComputedFields: never
                  Insert: {
                    "accepts"?: string,"address"?: string,"ahead_days"?: number,"allow_biters"?: boolean,"big_minutes"?: number,"capacity"?: number,"clean_minutes"?: number,"created_at"?: string,"cutoff_hours"?: number,"disclaimer"?: string,"email_message"?: string,"facebook"?: string,"heavy_minutes"?: number,"hours": NonNullable<Json>,"id"?: string,"info"?: string,"kg_big"?: number,"kg_max"?: number | null,"kg_small"?: number,"lead_hours"?: number,"map_url"?: string,"moves"?: string,"name": string,"needs_card"?: boolean,"notice_email": string,"phone": string,"photos"?: (string)[],"shop_id": string,"slug": string,"some_minutes"?: number,"xl_minutes"?: number
                  }
                  Update: {
                    "accepts"?: string,"address"?: string,"ahead_days"?: number,"allow_biters"?: boolean,"big_minutes"?: number,"capacity"?: number,"clean_minutes"?: number,"created_at"?: string,"cutoff_hours"?: number,"disclaimer"?: string,"email_message"?: string,"facebook"?: string,"heavy_minutes"?: number,"hours"?: NonNullable<Json>,"id"?: string,"info"?: string,"kg_big"?: number,"kg_max"?: number | null,"kg_small"?: number,"lead_hours"?: number,"map_url"?: string,"moves"?: string,"name"?: string,"needs_card"?: boolean,"notice_email"?: string,"phone"?: string,"photos"?: (string)[],"shop_id"?: string,"slug"?: string,"some_minutes"?: number,"xl_minutes"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "branches_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "shops"
      referencedColumns: ["id"]
    }
                  ]
                },"emails": {
                  Row: {
                    "attempts": number,"booking_id": string,"claimed_at": string | null,"created_at": string,"error": string | null,"id": string,"kind": string,"once_key": string,"recipient": string,"send_before": string,"sent_at": string | null,"status": string,"visit_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"booking_id": string,"claimed_at"?: string | null,"created_at"?: string,"error"?: string | null,"id"?: string,"kind": string,"once_key": string,"recipient": string,"send_before"?: string,"sent_at"?: string | null,"status"?: string,"visit_id"?: string | null
                  }
                  Update: {
                    "attempts"?: number,"booking_id"?: string,"claimed_at"?: string | null,"created_at"?: string,"error"?: string | null,"id"?: string,"kind"?: string,"once_key"?: string,"recipient"?: string,"send_before"?: string,"sent_at"?: string | null,"status"?: string,"visit_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "emails_booking_id_fkey"
      columns: ["booking_id"]
isOneToOne: false
      referencedRelation: "bookings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "emails_visit_id_fkey"
      columns: ["visit_id"]
isOneToOne: false
      referencedRelation: "visits"
      referencedColumns: ["id"]
    }
                  ]
                },"extras": {
                  Row: {
                    "branch_id": string,"id": string,"minutes": number,"name": string,"position": number,"price": number
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id": string,"id"?: string,"minutes"?: number,"name": string,"position"?: number,"price": number
                  }
                  Update: {
                    "branch_id"?: string,"id"?: string,"minutes"?: number,"name"?: string,"position"?: number,"price"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "extras_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    }
                  ]
                },"invites": {
                  Row: {
                    "key_hash": string,"sent_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "key_hash": string,"sent_at"?: string,"user_id": string
                  }
                  Update: {
                    "key_hash"?: string,"sent_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"list_downloads": {
                  Row: {
                    "at": string,"shop_id": string,"who": string
                  }
                  ComputedFields: never
                  Insert: {
                    "at"?: string,"shop_id": string,"who": string
                  }
                  Update: {
                    "at"?: string,"shop_id"?: string,"who"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "list_downloads_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: true
      referencedRelation: "shops"
      referencedColumns: ["id"]
    }
                  ]
                },"members": {
                  Row: {
                    "branch_id": string | null,"can": (string)[],"created_at": string,"email": string,"name": string,"role": string,"shop_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id"?: string | null,"can"?: (string)[],"created_at"?: string,"email"?: string,"name"?: string,"role": string,"shop_id": string,"user_id": string
                  }
                  Update: {
                    "branch_id"?: string | null,"can"?: (string)[],"created_at"?: string,"email"?: string,"name"?: string,"role"?: string,"shop_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "members_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "members_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "shops"
      referencedColumns: ["id"]
    }
                  ]
                },"note_reads": {
                  Row: {
                    "note_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "note_id": string,"user_id": string
                  }
                  Update: {
                    "note_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "note_reads_note_id_fkey"
      columns: ["note_id"]
isOneToOne: false
      referencedRelation: "notes"
      referencedColumns: ["id"]
    }
                  ]
                },"notes": {
                  Row: {
                    "branch_id": string,"created_at": string,"id": string,"kind": string,"pet_name": string,"starts_at": string,"visit_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id": string,"created_at"?: string,"id"?: string,"kind": string,"pet_name": string,"starts_at": string,"visit_id": string
                  }
                  Update: {
                    "branch_id"?: string,"created_at"?: string,"id"?: string,"kind"?: string,"pet_name"?: string,"starts_at"?: string,"visit_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notes_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notes_visit_id_fkey"
      columns: ["visit_id"]
isOneToOne: false
      referencedRelation: "visits"
      referencedColumns: ["id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount": number,"booking_id": string,"created_at": string,"id": string,"paid_at": string | null,"provider": string,"provider_ref": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"booking_id": string,"created_at"?: string,"id"?: string,"paid_at"?: string | null,"provider": string,"provider_ref": string,"status"?: string
                  }
                  Update: {
                    "amount"?: number,"booking_id"?: string,"created_at"?: string,"id"?: string,"paid_at"?: string | null,"provider"?: string,"provider_ref"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_booking_id_fkey"
      columns: ["booking_id"]
isOneToOne: false
      referencedRelation: "bookings"
      referencedColumns: ["id"]
    }
                  ]
                },"pet_changes": {
                  Row: {
                    "created_at": string,"id": string,"pet_id": string,"who": string,"words": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"pet_id": string,"who": string,"words": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"pet_id"?: string,"who"?: string,"words"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "pet_changes_pet_id_fkey"
      columns: ["pet_id"]
isOneToOne: false
      referencedRelation: "pets"
      referencedColumns: ["id"]
    }
                  ]
                },"pets": {
                  Row: {
                    "age": string,"breed": string,"created_at": string,"customer_name": string,"emails": (string)[],"gender": string,"id": string,"kind": string,"mobile": string,"name": string,"shop_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "age"?: string,"breed"?: string,"created_at"?: string,"customer_name"?: string,"emails"?: (string)[],"gender"?: string,"id"?: string,"kind": string,"mobile"?: string,"name": string,"shop_id": string
                  }
                  Update: {
                    "age"?: string,"breed"?: string,"created_at"?: string,"customer_name"?: string,"emails"?: (string)[],"gender"?: string,"id"?: string,"kind"?: string,"mobile"?: string,"name"?: string,"shop_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "pets_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "shops"
      referencedColumns: ["id"]
    }
                  ]
                },"promos": {
                  Row: {
                    "active": boolean,"amount": number | null,"code": string,"created_at": string,"end_date": string,"id": string,"percent": number | null,"shop_id": string,"start_date": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"amount"?: number | null,"code": string,"created_at"?: string,"end_date": string,"id"?: string,"percent"?: number | null,"shop_id": string,"start_date": string
                  }
                  Update: {
                    "active"?: boolean,"amount"?: number | null,"code"?: string,"created_at"?: string,"end_date"?: string,"id"?: string,"percent"?: number | null,"shop_id"?: string,"start_date"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "promos_shop_id_fkey"
      columns: ["shop_id"]
isOneToOne: false
      referencedRelation: "shops"
      referencedColumns: ["id"]
    }
                  ]
                },"services": {
                  Row: {
                    "branch_id": string,"description": string,"hidden": boolean,"id": string,"knots_heavy": number,"knots_some": number,"minutes": number,"name": string,"position": number,"price_big": number,"price_small": number,"price_xl": number
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id": string,"description"?: string,"hidden"?: boolean,"id"?: string,"knots_heavy"?: number,"knots_some"?: number,"minutes": number,"name": string,"position"?: number,"price_big": number,"price_small": number,"price_xl": number
                  }
                  Update: {
                    "branch_id"?: string,"description"?: string,"hidden"?: boolean,"id"?: string,"knots_heavy"?: number,"knots_some"?: number,"minutes"?: number,"name"?: string,"position"?: number,"price_big"?: number,"price_small"?: number,"price_xl"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "services_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    }
                  ]
                },"shops": {
                  Row: {
                    "accent_color": string,"button_color": string,"button_text": string,"code": string,"created_at": string,"description": string,"id": string,"labels": NonNullable<Json>,"last_number": number,"logo": string,"name": string,"page_color": string,"paused": boolean,"questions": NonNullable<Json>,"terms": string,"text_color": string,"theme": NonNullable<Json>,"tick": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accent_color"?: string,"button_color"?: string,"button_text"?: string,"code": string,"created_at"?: string,"description"?: string,"id"?: string,"labels"?: NonNullable<Json>,"last_number"?: number,"logo"?: string,"name": string,"page_color"?: string,"paused"?: boolean,"questions"?: NonNullable<Json>,"terms"?: string,"text_color"?: string,"theme"?: NonNullable<Json>,"tick"?: string
                  }
                  Update: {
                    "accent_color"?: string,"button_color"?: string,"button_text"?: string,"code"?: string,"created_at"?: string,"description"?: string,"id"?: string,"labels"?: NonNullable<Json>,"last_number"?: number,"logo"?: string,"name"?: string,"page_color"?: string,"paused"?: boolean,"questions"?: NonNullable<Json>,"terms"?: string,"text_color"?: string,"theme"?: NonNullable<Json>,"tick"?: string
                  }
                  Relationships: [
                    
                  ]
                },"special_days": {
                  Row: {
                    "branch_id": string,"closes": number | null,"end_date": string,"id": string,"opens": number | null,"start_date": string
                  }
                  ComputedFields: never
                  Insert: {
                    "branch_id": string,"closes"?: number | null,"end_date": string,"id"?: string,"opens"?: number | null,"start_date": string
                  }
                  Update: {
                    "branch_id"?: string,"closes"?: number | null,"end_date"?: string,"id"?: string,"opens"?: number | null,"start_date"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "special_days_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    }
                  ]
                },"visits": {
                  Row: {
                    "answered_at": string | null,"answers": NonNullable<Json>,"ask_busy_until": string | null,"ask_ends_at": string | null,"ask_starts_at": string | null,"base_only": boolean,"base_price": number,"booking_id": string,"branch_id": string,"busy_until": string,"cancel_reason": string,"card": string,"created_at": string,"discount": number,"ends_at": string,"extras": NonNullable<Json>,"hold_until": string | null,"id": string,"knots_charge": number,"knots_heavy": number,"knots_some": number,"note": string,"pet_age": string,"pet_breed": string,"pet_gender": string,"pet_id": string | null,"pet_kind": string,"pet_name": string,"photo": string,"price_big": number,"price_xl": number,"refund_asked_at": string | null,"refunded_at": string | null,"seen_knots": string | null,"seen_size": string | null,"service_name": string,"shop_due": number,"shop_paid": string | null,"shop_paid_at": string | null,"size": string,"size_charge": number,"starts_at": string,"status": string,"told_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "answered_at"?: string | null,"answers"?: NonNullable<Json>,"ask_busy_until"?: string | null,"ask_ends_at"?: string | null,"ask_starts_at"?: string | null,"base_only"?: boolean,"base_price": number,"booking_id": string,"branch_id": string,"busy_until": string,"cancel_reason"?: string,"card"?: string,"created_at"?: string,"discount"?: number,"ends_at": string,"extras"?: NonNullable<Json>,"hold_until"?: string | null,"id"?: string,"knots_charge"?: number,"knots_heavy"?: number,"knots_some"?: number,"note"?: string,"pet_age"?: string,"pet_breed"?: string,"pet_gender"?: string,"pet_id"?: string | null,"pet_kind"?: string,"pet_name"?: string,"photo"?: string,"price_big"?: number,"price_xl"?: number,"refund_asked_at"?: string | null,"refunded_at"?: string | null,"seen_knots"?: string | null,"seen_size"?: string | null,"service_name": string,"shop_due"?: number,"shop_paid"?: string | null,"shop_paid_at"?: string | null,"size": string,"size_charge"?: number,"starts_at": string,"status": string,"told_at"?: string | null
                  }
                  Update: {
                    "answered_at"?: string | null,"answers"?: NonNullable<Json>,"ask_busy_until"?: string | null,"ask_ends_at"?: string | null,"ask_starts_at"?: string | null,"base_only"?: boolean,"base_price"?: number,"booking_id"?: string,"branch_id"?: string,"busy_until"?: string,"cancel_reason"?: string,"card"?: string,"created_at"?: string,"discount"?: number,"ends_at"?: string,"extras"?: NonNullable<Json>,"hold_until"?: string | null,"id"?: string,"knots_charge"?: number,"knots_heavy"?: number,"knots_some"?: number,"note"?: string,"pet_age"?: string,"pet_breed"?: string,"pet_gender"?: string,"pet_id"?: string | null,"pet_kind"?: string,"pet_name"?: string,"photo"?: string,"price_big"?: number,"price_xl"?: number,"refund_asked_at"?: string | null,"refunded_at"?: string | null,"seen_knots"?: string | null,"seen_size"?: string | null,"service_name"?: string,"shop_due"?: number,"shop_paid"?: string | null,"shop_paid_at"?: string | null,"size"?: string,"size_charge"?: number,"starts_at"?: string,"status"?: string,"told_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "visits_booking_id_fkey"
      columns: ["booking_id"]
isOneToOne: false
      referencedRelation: "bookings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "visits_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "visits_pet_id_fkey"
      columns: ["pet_id"]
isOneToOne: false
      referencedRelation: "pets"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "add_booking":
{ Args: { "p_email": string,"p_extras": (string)[],"p_mobile": string,"p_name": string,"p_pet_kind": string,"p_pet_name": string,"p_service": string,"p_size": string,"p_source": string,"p_start": string }; Returns: string
                           },
"add_pet":
{ Args: { "p_extras": (string)[],"p_service": string,"p_size": string,"p_start": string,"p_token": string }; Returns: undefined
                           },
"admin_add_branch":
{ Args: { "p_address": string,"p_name": string,"p_phone": string,"p_shop": string }; Returns: string
                           },
"admin_add_shop":
{ Args: { "p_branch": string,"p_email": string,"p_name": string,"p_owner": string,"p_user": string }; Returns: string
                           },
"admin_add_user":
{ Args: { "p_branch"?: string,"p_name": string,"p_role": string,"p_shop": string,"p_user": string }; Returns: undefined
                           },
"admin_answer":
{ Args: { "p_id": string,"p_words": string }; Returns: undefined
                           },
"admin_default_plan":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_inbox":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_record_payment":
{ Args: { "p_amount": number,"p_due": string,"p_how": string,"p_shop": string }; Returns: undefined
                           },
"admin_remove_user":
{ Args: { "p_shop": string,"p_user": string }; Returns: boolean
                           },
"admin_save_client":
{ Args: { "p_client": Json,"p_shop": string }; Returns: undefined
                           },
"admin_save_default_plan":
{ Args: { "p_plan": Json }; Returns: undefined
                           },
"admin_save_plan":
{ Args: { "p_plan": Json,"p_shop": string }; Returns: undefined
                           },
"admin_set_paused":
{ Args: { "p_paused": boolean,"p_reason"?: string,"p_shop": string }; Returns: undefined
                           },
"admin_shops":
{ Args: { "p_shop"?: string }; Returns: Json
                           },
"admin_thread":
{ Args: { "p_id": string }; Returns: Json
                           },
"after_no":
{ Args: { "p_do": string,"p_visit": string }; Returns: undefined
                           },
"agree_to_pay":
{ Args: { "p_token": string }; Returns: undefined
                           },
"answer_move":
{ Args: { "p_visit": string,"p_yes": boolean }; Returns: undefined
                           },
"ask_refund":
{ Args: { "p_token": string,"p_visit": string }; Returns: undefined
                           },
"cancel_visit":
{ Args: { "p_reason"?: string,"p_visit": string }; Returns: undefined
                           },
"check_in":
{ Args: { "p_knots": string,"p_size": string,"p_visit": string,"p_yes": boolean }; Returns: undefined
                           },
"choose_pet":
{ Args: { "p_pet"?: string,"p_visit": string }; Returns: string
                           },
"claim_emails":
{ Args: { "p_booking"?: string }; Returns: {
              "attempts": number,
"booking_id": string,
"claimed_at": string | null,
"created_at": string,
"error": string | null,
"id": string,
"kind": string,
"once_key": string,
"recipient": string,
"send_before": string,
"sent_at": string | null,
"status": string,
"visit_id": string | null
            }[]
                          SetofOptions: {
        from: "*"
        to: "emails"
        isOneToOne: false
        isSetofReturn: true
      } },
"confirm_payment":
{ Args: { "p_amount": number,"p_provider": string,"p_provider_ref": string }; Returns: string
                           },
"contacts":
{ Args: { "p_bookings": (string)[] }; Returns: {
              "booking": string,"email": string,"has_email": boolean,"mobile": string,"name": string
            }[]
                           },
"customer_list":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"customer_move":
{ Args: { "p_start": string,"p_token": string,"p_visit": string }; Returns: string
                           },
"customer_move_times":
{ Args: { "p_token": string,"p_visit": string }; Returns: string[]
                           },
"customer_times":
{ Args: { "p_branch": string,"p_from": string,"p_minutes": number,"p_to": string }; Returns: string[]
                           },
"visit_totals":
{ Args: { "p_branch"?: string,"p_from": string,"p_to": string }; Returns: Json
                           },
"day_visits":
{ Args: { "p_day": string }; Returns: {
              "branch_id": string,"extras": Json,"id": string,"income": number,"pet_name": string,"service_name": string,"starts_at": string,"status": string,"visits_before": number
            }[]
                           },
"delete_old_holds":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"drop_pet":
{ Args: { "p_token": string,"p_visit": string }; Returns: undefined
                           },
"earlier_visits":
{ Args: { "p_visits": (string)[] }; Returns: {
              "earlier": string,"note": string,"starts_at": string,"visit": string
            }[]
                           },
"email_result":
{ Args: { "p_error": string,"p_id": string }; Returns: undefined
                           },
"find_visits":
{ Args: { "p_filter": Json,"p_shop": string }; Returns: Json
                           },
"finish_visit":
{ Args: { "p_email": boolean,"p_note": string,"p_visit": string }; Returns: boolean
                           },
"fix_pet":
{ Args: { "p_data": Json,"p_pet": string }; Returns: undefined
                           },
"hold_time":
{ Args: { "p_branch": string,"p_extras": (string)[],"p_service": string,"p_size": string,"p_start": string }; Returns: string
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"last_download":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"list_downloaded":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"login_of":
{ Args: { "p_email": string }; Returns: {
              "taken": boolean,"user_id": string
            }[]
                           },
"messages_waiting":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"my_messages":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"my_notes":
{ Args: { "p_limit": number }; Returns: Json
                           },
"my_plan":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"pet_history":
{ Args: { "p_pet": string }; Returns: Json
                           },
"pet_matches":
{ Args: { "p_visit": string }; Returns: Json
                           },
"queue_reminders":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"read_notes":
{ Args: { "p_note"?: string }; Returns: undefined
                           },
"refund_sent":
{ Args: { "p_visit": string }; Returns: undefined
                           },
"release_hold":
{ Args: { "p_token": string }; Returns: undefined
                           },
"remove_staff":
{ Args: { "p_shop": string,"p_user": string }; Returns: undefined
                           },
"request_demo":
{ Args: { "p_data": Json }; Returns: undefined
                           },
"save_branch":
{ Args: { "p_branch": string,"p_data": Json }; Returns: number
                           },
"save_business":
{ Args: { "p_data": Json,"p_shop": string }; Returns: undefined
                           },
"save_details":
{ Args: { "p_answers": Json,"p_email": string,"p_mobile": string,"p_name": string,"p_pet_age": string,"p_pet_breed": string,"p_pet_gender": string,"p_pet_kind": string,"p_pet_name": string,"p_token": string,"p_visit"?: string }; Returns: undefined
                           },
"save_form":
{ Args: { "p_data": Json,"p_shop": string }; Returns: undefined
                           },
"save_pet_picture":
{ Args: { "p_path": string,"p_token": string,"p_visit": string,"p_what": string }; Returns: undefined
                           },
"save_promo":
{ Args: { "p_data": Json,"p_id"?: string,"p_shop": string }; Returns: undefined
                           },
"save_rules":
{ Args: { "p_branch": string,"p_data": Json }; Returns: undefined
                           },
"save_services":
{ Args: { "p_branch": string,"p_data": Json }; Returns: undefined
                           },
"save_staff":
{ Args: { "p_branch": string,"p_can": (string)[],"p_name": string,"p_shop": string,"p_user": string }; Returns: undefined
                           },
"send_message":
{ Args: { "p_words": string }; Returns: undefined
                           },
"set_visit_status":
{ Args: { "p_status": string,"p_visit": string }; Returns: undefined
                           },
"shop_paid":
{ Args: { "p_how": string,"p_visit": string }; Returns: undefined
                           },
"split_pet":
{ Args: { "p_visit": string }; Returns: string
                           },
"staff_list":
{ Args: { "p_shop": string }; Returns: {
              "branch_id": string,"can": (string)[],"email": string,"invited": boolean,"name": string,"user_id": string
            }[]
                           },
"staff_move":
{ Args: { "p_start": string,"p_visit": string }; Returns: undefined
                           },
"staff_move_times":
{ Args: { "p_from": string,"p_to": string,"p_visit": string }; Returns: string[]
                           },
"staff_times":
{ Args: { "p_day": string,"p_extras": (string)[],"p_service": string,"p_size": string }; Returns: string[]
                           },
"unused_pictures":
{ Args: Record<PropertyKey, never>; Returns: string[]
                           },
"use_promo":
{ Args: { "p_code": string,"p_token": string }; Returns: string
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

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
