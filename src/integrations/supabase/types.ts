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
      audit_logs: {
        Row: {
          action: string
          created_at: string
          entity: string
          entity_id: string | null
          id: string
          metadata_json: Json | null
          organization_id: string | null
          user_id: string | null
          user_role: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          entity: string
          entity_id?: string | null
          id?: string
          metadata_json?: Json | null
          organization_id?: string | null
          user_id?: string | null
          user_role?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          entity?: string
          entity_id?: string | null
          id?: string
          metadata_json?: Json | null
          organization_id?: string | null
          user_id?: string | null
          user_role?: string | null
        }
        Relationships: []
      }
      bank_statements: {
        Row: {
          bank_account_id: string
          confirmed_at: string | null
          confirmed_by: string | null
          extraction_confidence_score: number | null
          file_url: string | null
          id: string
          needs_review: boolean
          project_execution_id: string
          statement_period_end: string | null
          statement_period_start: string | null
          uploaded_at: string
          uploaded_by: string
        }
        ComputedFields: never
        Insert: {
          bank_account_id: string
          confirmed_at?: string | null
          confirmed_by?: string | null
          extraction_confidence_score?: number | null
          file_url?: string | null
          id?: string
          needs_review?: boolean
          project_execution_id: string
          statement_period_end?: string | null
          statement_period_start?: string | null
          uploaded_at?: string
          uploaded_by: string
        }
        Update: {
          bank_account_id?: string
          confirmed_at?: string | null
          confirmed_by?: string | null
          extraction_confidence_score?: number | null
          file_url?: string | null
          id?: string
          needs_review?: boolean
          project_execution_id?: string
          statement_period_end?: string | null
          statement_period_start?: string | null
          uploaded_at?: string
          uploaded_by?: string
        }
        Relationships: []
      }
      bank_transactions: {
        Row: {
          amount: number
          balance_after: number | null
          bank_account_id: string
          bank_statement_id: string
          created_at: string
          description_raw: string
          direction: string
          document_id_reference: string | null
          id: string
          parsed_json: Json | null
          posting_date: string | null
          transaction_date: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          balance_after?: number | null
          bank_account_id: string
          bank_statement_id: string
          created_at?: string
          description_raw: string
          direction?: string
          document_id_reference?: string | null
          id?: string
          parsed_json?: Json | null
          posting_date?: string | null
          transaction_date: string
        }
        Update: {
          amount?: number
          balance_after?: number | null
          bank_account_id?: string
          bank_statement_id?: string
          created_at?: string
          description_raw?: string
          direction?: string
          document_id_reference?: string | null
          id?: string
          parsed_json?: Json | null
          posting_date?: string | null
          transaction_date?: string
        }
        Relationships: []
      }
      cnpq_areas: {
        Row: {
          code: string
          full_path: string
          level: number
          name: string
          parent_code: string | null
        }
        ComputedFields: never
        Insert: {
          code: string
          full_path: string
          level: number
          name: string
          parent_code?: string | null
        }
        Update: {
          code?: string
          full_path?: string
          level?: number
          name?: string
          parent_code?: string | null
        }
        Relationships: []
      }
      demonstration_requests: {
        Row: {
          created_at: string
          email: string
          id: string
          institution: string
          message: string
          module: string
          name: string
          notification_id: string | null
          notification_status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          institution: string
          message?: string
          module: string
          name: string
          notification_id?: string | null
          notification_status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          institution?: string
          message?: string
          module?: string
          name?: string
          notification_id?: string | null
          notification_status?: string
          updated_at?: string
        }
        Relationships: []
      }
      editais: {
        Row: {
          blind_code_prefix: string | null
          blind_code_strategy: string
          blind_review_enabled: boolean
          cancellation_reason: string | null
          created_at: string
          created_by: string
          deleted_at: string | null
          description: string | null
          end_date: string | null
          form_id: string | null
          id: string
          is_public: boolean
          min_reviewers_per_proposal: number | null
          organization_id: string
          published_at: string | null
          review_deadline: string | null
          start_date: string | null
          status: Database["public"]["Enums"]["edital_status"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          blind_code_prefix?: string | null
          blind_code_strategy?: string
          blind_review_enabled?: boolean
          cancellation_reason?: string | null
          created_at?: string
          created_by: string
          deleted_at?: string | null
          description?: string | null
          end_date?: string | null
          form_id?: string | null
          id?: string
          is_public?: boolean
          min_reviewers_per_proposal?: number | null
          organization_id: string
          published_at?: string | null
          review_deadline?: string | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["edital_status"]
          title: string
          updated_at?: string
        }
        Update: {
          blind_code_prefix?: string | null
          blind_code_strategy?: string
          blind_review_enabled?: boolean
          cancellation_reason?: string | null
          created_at?: string
          created_by?: string
          deleted_at?: string | null
          description?: string | null
          end_date?: string | null
          form_id?: string | null
          id?: string
          is_public?: boolean
          min_reviewers_per_proposal?: number | null
          organization_id?: string
          published_at?: string | null
          review_deadline?: string | null
          start_date?: string | null
          status?: Database["public"]["Enums"]["edital_status"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "editais_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      edital_areas: {
        Row: {
          edital_id: string
          id: string
          knowledge_area_id: string
        }
        ComputedFields: never
        Insert: {
          edital_id: string
          id?: string
          knowledge_area_id: string
        }
        Update: {
          edital_id?: string
          id?: string
          knowledge_area_id?: string
        }
        Relationships: []
      }
      edital_form_schemas: {
        Row: {
          created_at: string
          edital_id: string
          id: string
          is_active: boolean
          schema_json: NonNullable<Json>
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          edital_id: string
          id?: string
          is_active?: boolean
          schema_json?: NonNullable<Json>
          version?: number
        }
        Update: {
          created_at?: string
          edital_id?: string
          id?: string
          is_active?: boolean
          schema_json?: NonNullable<Json>
          version?: number
        }
        Relationships: []
      }
      edital_forms: {
        Row: {
          created_at: string
          edital_id: string
          id: string
          knowledge_area_mode: string
          knowledge_area_required: boolean
          organization_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          edital_id: string
          id?: string
          knowledge_area_mode?: string
          knowledge_area_required?: boolean
          organization_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          edital_id?: string
          id?: string
          knowledge_area_mode?: string
          knowledge_area_required?: boolean
          organization_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      edital_submission_drafts: {
        Row: {
          answers: NonNullable<Json>
          cnpq_area_code: string | null
          created_at: string
          edital_id: string
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answers?: NonNullable<Json>
          cnpq_area_code?: string | null
          created_at?: string
          edital_id: string
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          answers?: NonNullable<Json>
          cnpq_area_code?: string | null
          created_at?: string
          edital_id?: string
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      edital_submission_files: {
        Row: {
          created_at: string
          file_type: string
          file_url: string
          id: string
          submission_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_type?: string
          file_url: string
          id?: string
          submission_id: string
        }
        Update: {
          created_at?: string
          file_type?: string
          file_url?: string
          id?: string
          submission_id?: string
        }
        Relationships: []
      }
      edital_submissions: {
        Row: {
          answers: NonNullable<Json>
          cnpq_area_code: string | null
          created_at: string
          edital_id: string
          form_version_id: string | null
          id: string
          integrity_hash: string | null
          integrity_status: string | null
          pdf_integrity_hash: string | null
          protocol: string | null
          status: string
          submitted_at: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answers?: NonNullable<Json>
          cnpq_area_code?: string | null
          created_at?: string
          edital_id: string
          form_version_id?: string | null
          id?: string
          integrity_hash?: string | null
          integrity_status?: string | null
          pdf_integrity_hash?: string | null
          protocol?: string | null
          status?: string
          submitted_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          answers?: NonNullable<Json>
          cnpq_area_code?: string | null
          created_at?: string
          edital_id?: string
          form_version_id?: string | null
          id?: string
          integrity_hash?: string | null
          integrity_status?: string | null
          pdf_integrity_hash?: string | null
          protocol?: string | null
          status?: string
          submitted_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      expense_payments: {
        Row: {
          bank_transaction_id: string
          created_at: string
          expense_id: string
          id: string
          paid_amount: number
          paid_date: string
        }
        ComputedFields: never
        Insert: {
          bank_transaction_id: string
          created_at?: string
          expense_id: string
          id?: string
          paid_amount: number
          paid_date: string
        }
        Update: {
          bank_transaction_id?: string
          created_at?: string
          expense_id?: string
          id?: string
          paid_amount?: number
          paid_date?: string
        }
        Relationships: []
      }
      fomento_bolsistas: {
        Row: {
          area_conhecimento: string | null
          coordenador: string | null
          coorientador: string | null
          cotas_total: number | null
          cpf_bolsista: string | null
          created_at: string | null
          created_by: string | null
          data_fim: string | null
          data_inicio: string | null
          edital: string | null
          email_bolsista: string | null
          extracted_by_ai: boolean | null
          id: string
          modalidade: string | null
          nome_bolsista: string
          numero_termo: string | null
          organization_id: string | null
          orgao_financiador: string | null
          orientador: string | null
          ppg_nome: string | null
          project_id: string | null
          status: string | null
          titulo_plano: string | null
          updated_at: string | null
          valor_mensal: number | null
          valor_total: number | null
        }
        ComputedFields: never
        Insert: {
          area_conhecimento?: string | null
          coordenador?: string | null
          coorientador?: string | null
          cotas_total?: number | null
          cpf_bolsista?: string | null
          created_at?: string | null
          created_by?: string | null
          data_fim?: string | null
          data_inicio?: string | null
          edital?: string | null
          email_bolsista?: string | null
          extracted_by_ai?: boolean | null
          id?: string
          modalidade?: string | null
          nome_bolsista: string
          numero_termo?: string | null
          organization_id?: string | null
          orgao_financiador?: string | null
          orientador?: string | null
          ppg_nome?: string | null
          project_id?: string | null
          status?: string | null
          titulo_plano?: string | null
          updated_at?: string | null
          valor_mensal?: number | null
          valor_total?: never
        }
        Update: {
          area_conhecimento?: string | null
          coordenador?: string | null
          coorientador?: string | null
          cotas_total?: number | null
          cpf_bolsista?: string | null
          created_at?: string | null
          created_by?: string | null
          data_fim?: string | null
          data_inicio?: string | null
          edital?: string | null
          email_bolsista?: string | null
          extracted_by_ai?: boolean | null
          id?: string
          modalidade?: string | null
          nome_bolsista?: string
          numero_termo?: string | null
          organization_id?: string | null
          orgao_financiador?: string | null
          orientador?: string | null
          ppg_nome?: string | null
          project_id?: string | null
          status?: string | null
          titulo_plano?: string | null
          updated_at?: string | null
          valor_mensal?: number | null
          valor_total?: never
        }
        Relationships: [
          {
            foreignKeyName: "fomento_bolsistas_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "fomento_organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fomento_bolsistas_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "fomento_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      fomento_documents: {
        Row: {
          created_at: string | null
          descricao: string | null
          id: string
          nome: string
          organization_id: string | null
          project_id: string
          storage_path: string
          tamanho_bytes: number | null
          tipo: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          descricao?: string | null
          id?: string
          nome: string
          organization_id?: string | null
          project_id: string
          storage_path: string
          tamanho_bytes?: number | null
          tipo?: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string | null
          descricao?: string | null
          id?: string
          nome?: string
          organization_id?: string | null
          project_id?: string
          storage_path?: string
          tamanho_bytes?: number | null
          tipo?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fomento_documents_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fomento_documents_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "fomento_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      fomento_invite_log: {
        Row: {
          email: string
          enviado_em: string
          enviado_por: string
          id: string
          organization_id: string
        }
        ComputedFields: never
        Insert: {
          email: string
          enviado_em?: string
          enviado_por: string
          id?: string
          organization_id: string
        }
        Update: {
          email?: string
          enviado_em?: string
          enviado_por?: string
          id?: string
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fomento_invite_log_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "fomento_organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      fomento_metas: {
        Row: {
          ano: number
          created_at: string
          created_by: string | null
          id: string
          meta_bolsas: number
          meta_captacao: number
          meta_pesquisadores: number
          meta_projetos: number
          organization_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ano: number
          created_at?: string
          created_by?: string | null
          id?: string
          meta_bolsas?: number
          meta_captacao?: number
          meta_pesquisadores?: number
          meta_projetos?: number
          organization_id?: string | null
          updated_at?: string
        }
        Update: {
          ano?: number
          created_at?: string
          created_by?: string | null
          id?: string
          meta_bolsas?: number
          meta_captacao?: number
          meta_pesquisadores?: number
          meta_projetos?: number
          organization_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fomento_metas_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "fomento_organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      fomento_organizations: {
        Row: {
          admin_email: string | null
          admin_name: string | null
          admin_status: string
          admin_user_id: string | null
          created_at: string
          emec_code: string | null
          id: string
          name: string
          plan: string
          sigla: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_email?: string | null
          admin_name?: string | null
          admin_status?: string
          admin_user_id?: string | null
          created_at?: string
          emec_code?: string | null
          id?: string
          name: string
          plan?: string
          sigla?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          admin_email?: string | null
          admin_name?: string | null
          admin_status?: string
          admin_user_id?: string | null
          created_at?: string
          emec_code?: string | null
          id?: string
          name?: string
          plan?: string
          sigla?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      fomento_parcerias: {
        Row: {
          cnpj: string | null
          created_at: string | null
          created_by: string | null
          id: string
          instituicao_nome: string | null
          modalidade: string | null
          num_beneficiarios: number | null
          num_parcelas: number | null
          numero_contrato: string | null
          organization_id: string | null
          ppg_nome: string | null
          status: string | null
          tipo: string | null
          tipo_instituicao: string | null
          titulo: string
          updated_at: string | null
          valor_mensal_aluno: number | null
          valor_total: number | null
        }
        ComputedFields: never
        Insert: {
          cnpj?: string | null
          created_at?: string | null
          created_by?: string | null
          id?: string
          instituicao_nome?: string | null
          modalidade?: string | null
          num_beneficiarios?: number | null
          num_parcelas?: number | null
          numero_contrato?: string | null
          organization_id?: string | null
          ppg_nome?: string | null
          status?: string | null
          tipo?: string | null
          tipo_instituicao?: string | null
          titulo: string
          updated_at?: string | null
          valor_mensal_aluno?: number | null
          valor_total?: number | null
        }
        Update: {
          cnpj?: string | null
          created_at?: string | null
          created_by?: string | null
          id?: string
          instituicao_nome?: string | null
          modalidade?: string | null
          num_beneficiarios?: number | null
          num_parcelas?: number | null
          numero_contrato?: string | null
          organization_id?: string | null
          ppg_nome?: string | null
          status?: string | null
          tipo?: string | null
          tipo_instituicao?: string | null
          titulo?: string
          updated_at?: string | null
          valor_mensal_aluno?: number | null
          valor_total?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "fomento_parcerias_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "fomento_organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      fomento_projects: {
        Row: {
          ano: number | null
          area: string | null
          bolsistas_doutorado: number | null
          bolsistas_extensao: number | null
          bolsistas_ic: number | null
          bolsistas_mestrado: number | null
          bolsistas_pos_doc: number | null
          created_at: string | null
          created_by: string | null
          data_assinatura: string | null
          edital: string | null
          extracted_by_ai: boolean | null
          fonte: string | null
          id: string
          natureza: string | null
          organization_id: string | null
          orgao_financiador: string | null
          pesquisador_principal: string
          ppg_nome: string | null
          processo_uvv: string | null
          status: string | null
          tipo_servico: string | null
          titulo: string
          updated_at: string | null
          valor_total: number | null
          vigencia_fim: string | null
          vigencia_inicio: string | null
          vinculo_academico: string | null
        }
        ComputedFields: never
        Insert: {
          ano?: number | null
          area?: string | null
          bolsistas_doutorado?: number | null
          bolsistas_extensao?: number | null
          bolsistas_ic?: number | null
          bolsistas_mestrado?: number | null
          bolsistas_pos_doc?: number | null
          created_at?: string | null
          created_by?: string | null
          data_assinatura?: string | null
          edital?: string | null
          extracted_by_ai?: boolean | null
          fonte?: string | null
          id?: string
          natureza?: string | null
          organization_id?: string | null
          orgao_financiador?: string | null
          pesquisador_principal: string
          ppg_nome?: string | null
          processo_uvv?: string | null
          status?: string | null
          tipo_servico?: string | null
          titulo: string
          updated_at?: string | null
          valor_total?: number | null
          vigencia_fim?: string | null
          vigencia_inicio?: string | null
          vinculo_academico?: string | null
        }
        Update: {
          ano?: number | null
          area?: string | null
          bolsistas_doutorado?: number | null
          bolsistas_extensao?: number | null
          bolsistas_ic?: number | null
          bolsistas_mestrado?: number | null
          bolsistas_pos_doc?: number | null
          created_at?: string | null
          created_by?: string | null
          data_assinatura?: string | null
          edital?: string | null
          extracted_by_ai?: boolean | null
          fonte?: string | null
          id?: string
          natureza?: string | null
          organization_id?: string | null
          orgao_financiador?: string | null
          pesquisador_principal?: string
          ppg_nome?: string | null
          processo_uvv?: string | null
          status?: string | null
          tipo_servico?: string | null
          titulo?: string
          updated_at?: string | null
          valor_total?: number | null
          vigencia_fim?: string | null
          vigencia_inicio?: string | null
          vinculo_academico?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fomento_projects_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "fomento_organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      fomento_rubricas: {
        Row: {
          id: string
          project_id: string
          tipo: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          id?: string
          project_id: string
          tipo: string
          valor?: number
        }
        Update: {
          id?: string
          project_id?: string
          tipo?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "fomento_rubricas_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "fomento_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      fomento_team: {
        Row: {
          email: string | null
          funcao: string | null
          id: string
          nome: string
          project_id: string
        }
        ComputedFields: never
        Insert: {
          email?: string | null
          funcao?: string | null
          id?: string
          nome: string
          project_id: string
        }
        Update: {
          email?: string | null
          funcao?: string | null
          id?: string
          nome?: string
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fomento_team_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "fomento_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      form_fields: {
        Row: {
          created_at: string
          field_type: Database["public"]["Enums"]["field_type"]
          form_id: string
          help_text: string | null
          id: string
          is_required: boolean
          label: string
          max_chars: number | null
          min_chars: number | null
          options: Json | null
          section_description: string | null
          section_title: string | null
          sort_order: number
          updated_at: string
          validation_rules: Json | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          field_type?: Database["public"]["Enums"]["field_type"]
          form_id: string
          help_text?: string | null
          id?: string
          is_required?: boolean
          label: string
          max_chars?: number | null
          min_chars?: number | null
          options?: Json | null
          section_description?: string | null
          section_title?: string | null
          sort_order?: number
          updated_at?: string
          validation_rules?: Json | null
        }
        Update: {
          created_at?: string
          field_type?: Database["public"]["Enums"]["field_type"]
          form_id?: string
          help_text?: string | null
          id?: string
          is_required?: boolean
          label?: string
          max_chars?: number | null
          min_chars?: number | null
          options?: Json | null
          section_description?: string | null
          section_title?: string | null
          sort_order?: number
          updated_at?: string
          validation_rules?: Json | null
        }
        Relationships: []
      }
      form_knowledge_areas: {
        Row: {
          code: string | null
          created_at: string
          description: string | null
          form_id: string
          id: string
          is_active: boolean
          name: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code?: string | null
          created_at?: string
          description?: string | null
          form_id: string
          id?: string
          is_active?: boolean
          name: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          code?: string | null
          created_at?: string
          description?: string | null
          form_id?: string
          id?: string
          is_active?: boolean
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      form_question_options: {
        Row: {
          created_at: string
          id: string
          label: string
          question_id: string
          sort_order: number
          updated_at: string
          value: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          label: string
          question_id: string
          sort_order?: number
          updated_at?: string
          value: string
        }
        Update: {
          created_at?: string
          id?: string
          label?: string
          question_id?: string
          sort_order?: number
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      form_questions: {
        Row: {
          created_at: string
          form_id: string
          help_text: string | null
          id: string
          is_required: boolean
          label: string
          options: Json | null
          options_source: string | null
          section: string
          section_id: string | null
          sort_order: number
          type: string
          updated_at: string
          validation_rules: Json | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          form_id: string
          help_text?: string | null
          id?: string
          is_required?: boolean
          label: string
          options?: Json | null
          options_source?: string | null
          section?: string
          section_id?: string | null
          sort_order?: number
          type?: string
          updated_at?: string
          validation_rules?: Json | null
        }
        Update: {
          created_at?: string
          form_id?: string
          help_text?: string | null
          id?: string
          is_required?: boolean
          label?: string
          options?: Json | null
          options_source?: string | null
          section?: string
          section_id?: string | null
          sort_order?: number
          type?: string
          updated_at?: string
          validation_rules?: Json | null
        }
        Relationships: []
      }
      form_response_drafts: {
        Row: {
          created_at: string
          data: NonNullable<Json>
          edital_id: string
          form_id: string
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data?: NonNullable<Json>
          edital_id: string
          form_id: string
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          data?: NonNullable<Json>
          edital_id?: string
          form_id?: string
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      form_sections: {
        Row: {
          created_at: string
          description: string | null
          form_id: string
          id: string
          sort_order: number
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          form_id: string
          id?: string
          sort_order?: number
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          form_id?: string
          id?: string
          sort_order?: number
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      form_versions: {
        Row: {
          created_at: string
          created_by: string | null
          form_id: string
          id: string
          snapshot: NonNullable<Json>
          status: string
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          form_id: string
          id?: string
          snapshot: NonNullable<Json>
          status?: string
          version?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          form_id?: string
          id?: string
          snapshot?: NonNullable<Json>
          status?: string
          version?: number
        }
        Relationships: []
      }
      forms: {
        Row: {
          code: string
          created_at: string
          created_by: string
          description: string | null
          id: string
          name: string
          organization_id: string
          status: Database["public"]["Enums"]["form_status"]
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          created_by: string
          description?: string | null
          id?: string
          name: string
          organization_id: string
          status?: Database["public"]["Enums"]["form_status"]
          updated_at?: string
          version?: number
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string
          description?: string | null
          id?: string
          name?: string
          organization_id?: string
          status?: Database["public"]["Enums"]["form_status"]
          updated_at?: string
          version?: number
        }
        Relationships: []
      }
      identity_reveals: {
        Row: {
          edital_id: string
          id: string
          proposal_id: string
          reason: string
          revealed_at: string
          revealed_by: string
        }
        ComputedFields: never
        Insert: {
          edital_id: string
          id?: string
          proposal_id: string
          reason: string
          revealed_at?: string
          revealed_by: string
        }
        Update: {
          edital_id?: string
          id?: string
          proposal_id?: string
          reason?: string
          revealed_at?: string
          revealed_by?: string
        }
        Relationships: []
      }
      institutions: {
        Row: {
          category: string | null
          created_at: string
          id: string
          is_active: boolean
          municipio: string | null
          name: string
          organization_type: string | null
          sigla: string | null
          source: string
          uf: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          municipio?: string | null
          name: string
          organization_type?: string | null
          sigla?: string | null
          source?: string
          uf?: string | null
        }
        Update: {
          category?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          municipio?: string | null
          name?: string
          organization_type?: string | null
          sigla?: string | null
          source?: string
          uf?: string | null
        }
        Relationships: []
      }
      knowledge_areas: {
        Row: {
          code: string | null
          created_at: string
          edital_id: string | null
          id: string
          is_active: boolean
          level: number
          name: string
          organization_id: string
          parent_id: string | null
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code?: string | null
          created_at?: string
          edital_id?: string | null
          id?: string
          is_active?: boolean
          level?: number
          name: string
          organization_id: string
          parent_id?: string | null
          sort_order?: number
          updated_at?: string
        }
        Update: {
          code?: string | null
          created_at?: string
          edital_id?: string | null
          id?: string
          is_active?: boolean
          level?: number
          name?: string
          organization_id?: string
          parent_id?: string | null
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      oe_coleta: {
        Row: {
          erro: string | null
          eventos_gerados: number | null
          fonte_id: string
          id: string
          iniciou_em: string
          itens_vistos: number | null
          ok: boolean | null
          robots_status: string | null
          terminou_em: string | null
        }
        ComputedFields: never
        Insert: {
          erro?: string | null
          eventos_gerados?: number | null
          fonte_id: string
          id?: string
          iniciou_em?: string
          itens_vistos?: number | null
          ok?: boolean | null
          robots_status?: string | null
          terminou_em?: string | null
        }
        Update: {
          erro?: string | null
          eventos_gerados?: number | null
          fonte_id?: string
          id?: string
          iniciou_em?: string
          itens_vistos?: number | null
          ok?: boolean | null
          robots_status?: string | null
          terminou_em?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "oe_coleta_fonte_id_fkey"
            columns: ["fonte_id"]
            isOneToOne: false
            referencedRelation: "oe_fonte"
            referencedColumns: ["id"]
          },
        ]
      }
      oe_curador: {
        Row: {
          created_at: string
          id: string
          organization_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          organization_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          organization_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "oe_curador_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      oe_destinatario: {
        Row: {
          ativo: boolean
          canal: string
          confirmado_em: string | null
          endereco: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          canal: string
          confirmado_em?: string | null
          endereco: string
          id?: string
          user_id: string
        }
        Update: {
          ativo?: boolean
          canal?: string
          confirmado_em?: string | null
          endereco?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      oe_documento: {
        Row: {
          categoria: string | null
          ciclo: string | null
          edital_id: string
          etapa: string | null
          formato: string
          hash_sha256: string | null
          id: string
          publicado_em: string | null
          rotulo: string
          substituido: boolean
          termo_original: string | null
          tipo: string
          url: string
          versao: number
          vinculo_anterior_id: string | null
          visto_primeira_vez_em: string
        }
        ComputedFields: never
        Insert: {
          categoria?: string | null
          ciclo?: string | null
          edital_id: string
          etapa?: string | null
          formato?: string
          hash_sha256?: string | null
          id?: string
          publicado_em?: string | null
          rotulo: string
          substituido?: boolean
          termo_original?: string | null
          tipo: string
          url: string
          versao?: number
          vinculo_anterior_id?: string | null
          visto_primeira_vez_em?: string
        }
        Update: {
          categoria?: string | null
          ciclo?: string | null
          edital_id?: string
          etapa?: string | null
          formato?: string
          hash_sha256?: string | null
          id?: string
          publicado_em?: string | null
          rotulo?: string
          substituido?: boolean
          termo_original?: string | null
          tipo?: string
          url?: string
          versao?: number
          vinculo_anterior_id?: string | null
          visto_primeira_vez_em?: string
        }
        Relationships: [
          {
            foreignKeyName: "oe_documento_edital_id_fkey"
            columns: ["edital_id"]
            isOneToOne: false
            referencedRelation: "oe_edital"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oe_documento_vinculo_anterior_id_fkey"
            columns: ["vinculo_anterior_id"]
            isOneToOne: false
            referencedRelation: "oe_documento"
            referencedColumns: ["id"]
          },
        ]
      }
      oe_edital: {
        Row: {
          abrangencia: string | null
          ano: number
          areas: string[]
          arquivado_em: string | null
          arquivado_motivo: string | null
          categoria: string | null
          chave_externa: string
          contrapartida: string | null
          created_at: string
          embedding: string | null
          fonte_id: string
          id: string
          numero: string
          objetivo: string | null
          orgao: string
          palavras_chave: string[]
          publicado_em: string | null
          quem_pode: string | null
          recursos: string | null
          requisitos_ies: string | null
          restricao_ies: string | null
          resumo_tldr: string | null
          resumo_tldr_atualizado_em: string | null
          situacao: string
          status_curadoria: string
          termos_proximos: string[]
          tipo: string | null
          titulo: string
          updated_at: string
          url_oficial: string
          valor_confirmado_em: string | null
          valor_confirmado_por: string | null
          valor_observacao: string | null
          valor_tipo: string | null
          valor_total_reais: number | null
          verificado_em: string | null
          verificado_por: string | null
          visto_ultima_vez_em: string | null
        }
        ComputedFields: never
        Insert: {
          abrangencia?: string | null
          ano: number
          areas?: string[]
          arquivado_em?: string | null
          arquivado_motivo?: string | null
          categoria?: string | null
          chave_externa: string
          contrapartida?: string | null
          created_at?: string
          embedding?: string | null
          fonte_id: string
          id?: string
          numero: string
          objetivo?: string | null
          orgao?: string
          palavras_chave?: string[]
          publicado_em?: string | null
          quem_pode?: string | null
          recursos?: string | null
          requisitos_ies?: string | null
          restricao_ies?: string | null
          resumo_tldr?: string | null
          resumo_tldr_atualizado_em?: string | null
          situacao?: string
          status_curadoria?: string
          termos_proximos?: string[]
          tipo?: string | null
          titulo: string
          updated_at?: string
          url_oficial: string
          valor_confirmado_em?: string | null
          valor_confirmado_por?: string | null
          valor_observacao?: string | null
          valor_tipo?: string | null
          valor_total_reais?: number | null
          verificado_em?: string | null
          verificado_por?: string | null
          visto_ultima_vez_em?: string | null
        }
        Update: {
          abrangencia?: string | null
          ano?: number
          areas?: string[]
          arquivado_em?: string | null
          arquivado_motivo?: string | null
          categoria?: string | null
          chave_externa?: string
          contrapartida?: string | null
          created_at?: string
          embedding?: string | null
          fonte_id?: string
          id?: string
          numero?: string
          objetivo?: string | null
          orgao?: string
          palavras_chave?: string[]
          publicado_em?: string | null
          quem_pode?: string | null
          recursos?: string | null
          requisitos_ies?: string | null
          restricao_ies?: string | null
          resumo_tldr?: string | null
          resumo_tldr_atualizado_em?: string | null
          situacao?: string
          status_curadoria?: string
          termos_proximos?: string[]
          tipo?: string | null
          titulo?: string
          updated_at?: string
          url_oficial?: string
          valor_confirmado_em?: string | null
          valor_confirmado_por?: string | null
          valor_observacao?: string | null
          valor_tipo?: string | null
          valor_total_reais?: number | null
          verificado_em?: string | null
          verificado_por?: string | null
          visto_ultima_vez_em?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "oe_edital_fonte_id_fkey"
            columns: ["fonte_id"]
            isOneToOne: false
            referencedRelation: "oe_fonte"
            referencedColumns: ["id"]
          },
        ]
      }
      oe_envio: {
        Row: {
          canal: string
          created_at: string
          destinatario_id: string
          enviado_em: string | null
          erro: string | null
          evento_id: string | null
          id: string
          motivo: string
          organization_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          canal: string
          created_at?: string
          destinatario_id: string
          enviado_em?: string | null
          erro?: string | null
          evento_id?: string | null
          id?: string
          motivo?: string
          organization_id?: string | null
          status?: string
        }
        Update: {
          canal?: string
          created_at?: string
          destinatario_id?: string
          enviado_em?: string | null
          erro?: string | null
          evento_id?: string | null
          id?: string
          motivo?: string
          organization_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "oe_envio_destinatario_id_fkey"
            columns: ["destinatario_id"]
            isOneToOne: false
            referencedRelation: "oe_destinatario"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oe_envio_evento_id_fkey"
            columns: ["evento_id"]
            isOneToOne: false
            referencedRelation: "oe_evento"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oe_envio_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      oe_evento: {
        Row: {
          campo_afetado: string | null
          chave_dedup: string
          created_at: string
          documento_id: string | null
          edital_id: string
          etapa: string | null
          id: string
          liberado: boolean
          ocorrido_em: string
          origem: string
          tipo: string
          valor_anterior: string | null
          valor_novo: string | null
        }
        ComputedFields: never
        Insert: {
          campo_afetado?: string | null
          chave_dedup: string
          created_at?: string
          documento_id?: string | null
          edital_id: string
          etapa?: string | null
          id?: string
          liberado?: boolean
          ocorrido_em?: string
          origem?: string
          tipo: string
          valor_anterior?: string | null
          valor_novo?: string | null
        }
        Update: {
          campo_afetado?: string | null
          chave_dedup?: string
          created_at?: string
          documento_id?: string | null
          edital_id?: string
          etapa?: string | null
          id?: string
          liberado?: boolean
          ocorrido_em?: string
          origem?: string
          tipo?: string
          valor_anterior?: string | null
          valor_novo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "oe_evento_documento_id_fkey"
            columns: ["documento_id"]
            isOneToOne: false
            referencedRelation: "oe_documento"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oe_evento_edital_id_fkey"
            columns: ["edital_id"]
            isOneToOne: false
            referencedRelation: "oe_edital"
            referencedColumns: ["id"]
          },
        ]
      }
      oe_extracao: {
        Row: {
          campo: string
          confianca: string
          created_at: string
          documento_id: string | null
          edital_id: string | null
          fonte_id: string | null
          id: string
          pagina: number | null
          revisado_em: string | null
          revisado_por: string | null
          status: string
          trecho_origem: string | null
          url_origem: string | null
          valor: string | null
        }
        ComputedFields: never
        Insert: {
          campo: string
          confianca: string
          created_at?: string
          documento_id?: string | null
          edital_id?: string | null
          fonte_id?: string | null
          id?: string
          pagina?: number | null
          revisado_em?: string | null
          revisado_por?: string | null
          status?: string
          trecho_origem?: string | null
          url_origem?: string | null
          valor?: string | null
        }
        Update: {
          campo?: string
          confianca?: string
          created_at?: string
          documento_id?: string | null
          edital_id?: string | null
          fonte_id?: string | null
          id?: string
          pagina?: number | null
          revisado_em?: string | null
          revisado_por?: string | null
          status?: string
          trecho_origem?: string | null
          url_origem?: string | null
          valor?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "oe_extracao_documento_id_fkey"
            columns: ["documento_id"]
            isOneToOne: false
            referencedRelation: "oe_documento"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oe_extracao_edital_id_fkey"
            columns: ["edital_id"]
            isOneToOne: false
            referencedRelation: "oe_edital"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oe_extracao_fonte_id_fkey"
            columns: ["fonte_id"]
            isOneToOne: false
            referencedRelation: "oe_fonte"
            referencedColumns: ["id"]
          },
        ]
      }
      oe_fonte: {
        Row: {
          ativa: boolean
          created_at: string
          esfera: string | null
          falhas_seguidas: number
          id: string
          nome: string
          slug: string
          uf: string | null
          ultima_coleta_em: string | null
          ultimo_erro: string | null
          ultimo_ok_em: string | null
          updated_at: string
          url_base: string
        }
        ComputedFields: never
        Insert: {
          ativa?: boolean
          created_at?: string
          esfera?: string | null
          falhas_seguidas?: number
          id?: string
          nome: string
          slug: string
          uf?: string | null
          ultima_coleta_em?: string | null
          ultimo_erro?: string | null
          ultimo_ok_em?: string | null
          updated_at?: string
          url_base: string
        }
        Update: {
          ativa?: boolean
          created_at?: string
          esfera?: string | null
          falhas_seguidas?: number
          id?: string
          nome?: string
          slug?: string
          uf?: string | null
          ultima_coleta_em?: string | null
          ultimo_erro?: string | null
          ultimo_ok_em?: string | null
          updated_at?: string
          url_base?: string
        }
        Relationships: []
      }
      oe_org_config: {
        Row: {
          ativa: boolean
          created_at: string
          dominios_email: string[]
          fontes: string[]
          nome_exibicao: string | null
          organization_id: string
          remetente_email: string | null
          telegram_canal: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativa?: boolean
          created_at?: string
          dominios_email?: string[]
          fontes?: string[]
          nome_exibicao?: string | null
          organization_id: string
          remetente_email?: string | null
          telegram_canal?: string | null
          updated_at?: string
        }
        Update: {
          ativa?: boolean
          created_at?: string
          dominios_email?: string[]
          fontes?: string[]
          nome_exibicao?: string | null
          organization_id?: string
          remetente_email?: string | null
          telegram_canal?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "oe_org_config_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: true
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      oe_org_edital: {
        Row: {
          destaque: boolean
          edital_id: string
          nota: string | null
          organization_id: string
          programas: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          destaque?: boolean
          edital_id: string
          nota?: string | null
          organization_id: string
          programas?: string[]
          updated_at?: string
        }
        Update: {
          destaque?: boolean
          edital_id?: string
          nota?: string | null
          organization_id?: string
          programas?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "oe_org_edital_edital_fk"
            columns: ["edital_id"]
            isOneToOne: false
            referencedRelation: "oe_edital"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oe_org_edital_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      oe_perfil: {
        Row: {
          bio: string | null
          concluido_em: string | null
          instituicao_tipo: string | null
          lattes_url: string | null
          municipio: string | null
          orcid: string | null
          orientacao: string[]
          palavras_chave: string[]
          procura: string[]
          projeto_atual: string | null
          areas: string[]
          consentimento_lgpd: boolean
          embedding: string | null
          titulacao: string | null
          updated_at: string
          user_id: string
          vinculo: string | null
        }
        ComputedFields: never
        Insert: {
          bio?: string | null
          concluido_em?: string | null
          instituicao_tipo?: string | null
          lattes_url?: string | null
          municipio?: string | null
          orcid?: string | null
          orientacao?: string[]
          palavras_chave?: string[]
          procura?: string[]
          projeto_atual?: string | null
          areas?: string[]
          consentimento_lgpd?: boolean
          embedding?: string | null
          titulacao?: string | null
          updated_at?: string
          user_id: string
          vinculo?: string | null
        }
        Update: {
          bio?: string | null
          concluido_em?: string | null
          instituicao_tipo?: string | null
          lattes_url?: string | null
          municipio?: string | null
          orcid?: string | null
          orientacao?: string[]
          palavras_chave?: string[]
          procura?: string[]
          projeto_atual?: string | null
          areas?: string[]
          consentimento_lgpd?: boolean
          embedding?: string | null
          titulacao?: string | null
          updated_at?: string
          user_id?: string
          vinculo?: string | null
        }
        Relationships: []
      }
      oe_preenchimento: {
        Row: {
          atualizado_em: string
          campo: string
          edital_id: string
          estado: string
          modelo: string | null
          motivo: string | null
          trecho: string | null
          valor: Json | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          campo: string
          edital_id: string
          estado: string
          modelo?: string | null
          motivo?: string | null
          trecho?: string | null
          valor?: Json | null
        }
        Update: {
          atualizado_em?: string
          campo?: string
          edital_id?: string
          estado?: string
          modelo?: string | null
          motivo?: string | null
          trecho?: string | null
          valor?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "oe_preenchimento_edital_id_fkey"
            columns: ["edital_id"]
            isOneToOne: false
            referencedRelation: "oe_edital"
            referencedColumns: ["id"]
          },
        ]
      }
      oe_preferencia_alerta: {
        Row: {
          fontes: string[]
          lembretes_dias: number[]
          tipos_evento: string[]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          fontes?: string[]
          lembretes_dias?: number[]
          tipos_evento?: string[]
          user_id: string
        }
        Update: {
          fontes?: string[]
          lembretes_dias?: number[]
          tipos_evento?: string[]
          user_id?: string
        }
        Relationships: []
      }
      oe_rodada: {
        Row: {
          abertura: string | null
          edital_id: string
          id: string
          observacao: string | null
          ordem: number
          prazo_fim: string | null
          resultado_em: string | null
          texto_original: string | null
        }
        ComputedFields: never
        Insert: {
          abertura?: string | null
          edital_id: string
          id?: string
          observacao?: string | null
          ordem?: number
          prazo_fim?: string | null
          resultado_em?: string | null
          texto_original?: string | null
        }
        Update: {
          abertura?: string | null
          edital_id?: string
          id?: string
          observacao?: string | null
          ordem?: number
          prazo_fim?: string | null
          resultado_em?: string | null
          texto_original?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "oe_rodada_edital_id_fkey"
            columns: ["edital_id"]
            isOneToOne: false
            referencedRelation: "oe_edital"
            referencedColumns: ["id"]
          },
        ]
      }
      oe_seguidor_edital: {
        Row: {
          canal_email: boolean
          canal_telegram: boolean
          criado_em: string
          edital_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          canal_email?: boolean
          canal_telegram?: boolean
          criado_em?: string
          edital_id: string
          user_id: string
        }
        Update: {
          canal_email?: boolean
          canal_telegram?: boolean
          criado_em?: string
          edital_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "oe_seguidor_edital_edital_id_fkey"
            columns: ["edital_id"]
            isOneToOne: false
            referencedRelation: "oe_edital"
            referencedColumns: ["id"]
          },
        ]
      }
      oe_snapshot: {
        Row: {
          alterado_em: string
          chave: string
          fonte_id: string
          hash_sha256: string
          visto_em: string
        }
        ComputedFields: never
        Insert: {
          alterado_em?: string
          chave: string
          fonte_id: string
          hash_sha256: string
          visto_em?: string
        }
        Update: {
          alterado_em?: string
          chave?: string
          fonte_id?: string
          hash_sha256?: string
          visto_em?: string
        }
        Relationships: [
          {
            foreignKeyName: "oe_snapshot_fonte_id_fkey"
            columns: ["fonte_id"]
            isOneToOne: false
            referencedRelation: "oe_fonte"
            referencedColumns: ["id"]
          },
        ]
      }
      oe_vinculo_telegram: {
        Row: {
          created_at: string
          expira_em: string
          id: string
          token_hash: string
          usado_em: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expira_em: string
          id?: string
          token_hash: string
          usado_em?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          expira_em?: string
          id?: string
          token_hash?: string
          usado_em?: string | null
          user_id?: string
        }
        Relationships: []
      }
      organization_members: {
        Row: {
          created_at: string
          id: string
          organization_id: string
          role: Database["public"]["Enums"]["app_role"]
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          organization_id: string
          role?: Database["public"]["Enums"]["app_role"]
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          organization_id?: string
          role?: Database["public"]["Enums"]["app_role"]
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      organizations: {
        Row: {
          created_at: string
          domain: string | null
          id: string
          is_active: boolean
          logo_url: string | null
          name: string
          sigla: string | null
          slug: string
          staff_email_domains: string[]
          timezone: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          domain?: string | null
          id?: string
          is_active?: boolean
          logo_url?: string | null
          name: string
          sigla?: string | null
          slug: string
          staff_email_domains?: string[]
          timezone?: string
        }
        Update: {
          created_at?: string
          domain?: string | null
          id?: string
          is_active?: boolean
          logo_url?: string | null
          name?: string
          sigla?: string | null
          slug?: string
          staff_email_domains?: string[]
          timezone?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          address_city: string | null
          address_complement: string | null
          address_country: string | null
          address_neighborhood: string | null
          address_number: string | null
          address_state: string | null
          address_street: string | null
          address_zipcode: string | null
          cpf_hash: string | null
          cpf_last4: string | null
          created_at: string
          email: string | null
          fomento_org_id: string | null
          fomento_role: string | null
          full_name: string | null
          id: string
          instagram_url: string | null
          institution_affiliation: string | null
          institution_custom_name: string | null
          institution_id: string | null
          institution_type: string | null
          keywords: string[] | null
          lattes_url: string | null
          linkedin_url: string | null
          mini_bio: string | null
          phone: string | null
          photo_url: string | null
          professional_position: string | null
          profile_completed: boolean | null
          profile_completed_at: string | null
          receive_editais_notifications: boolean | null
          receive_news: boolean | null
          research_area_cnpq: string | null
          updated_at: string
          user_id: string
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          address_city?: string | null
          address_complement?: string | null
          address_country?: string | null
          address_neighborhood?: string | null
          address_number?: string | null
          address_state?: string | null
          address_street?: string | null
          address_zipcode?: string | null
          cpf_hash?: string | null
          cpf_last4?: string | null
          created_at?: string
          email?: string | null
          fomento_org_id?: string | null
          fomento_role?: string | null
          full_name?: string | null
          id?: string
          instagram_url?: string | null
          institution_affiliation?: string | null
          institution_custom_name?: string | null
          institution_id?: string | null
          institution_type?: string | null
          keywords?: string[] | null
          lattes_url?: string | null
          linkedin_url?: string | null
          mini_bio?: string | null
          phone?: string | null
          photo_url?: string | null
          professional_position?: string | null
          profile_completed?: boolean | null
          profile_completed_at?: string | null
          receive_editais_notifications?: boolean | null
          receive_news?: boolean | null
          research_area_cnpq?: string | null
          updated_at?: string
          user_id: string
          whatsapp?: string | null
        }
        Update: {
          address_city?: string | null
          address_complement?: string | null
          address_country?: string | null
          address_neighborhood?: string | null
          address_number?: string | null
          address_state?: string | null
          address_street?: string | null
          address_zipcode?: string | null
          cpf_hash?: string | null
          cpf_last4?: string | null
          created_at?: string
          email?: string | null
          fomento_org_id?: string | null
          fomento_role?: string | null
          full_name?: string | null
          id?: string
          instagram_url?: string | null
          institution_affiliation?: string | null
          institution_custom_name?: string | null
          institution_id?: string | null
          institution_type?: string | null
          keywords?: string[] | null
          lattes_url?: string | null
          linkedin_url?: string | null
          mini_bio?: string | null
          phone?: string | null
          photo_url?: string | null
          professional_position?: string | null
          profile_completed?: boolean | null
          profile_completed_at?: string | null
          receive_editais_notifications?: boolean | null
          receive_news?: boolean | null
          research_area_cnpq?: string | null
          updated_at?: string
          user_id?: string
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_fomento_org_id_fkey"
            columns: ["fomento_org_id"]
            isOneToOne: false
            referencedRelation: "fomento_organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      project_bank_accounts: {
        Row: {
          account_holder_document: string
          account_holder_name: string
          account_number: string
          account_type: string
          bank_code: string | null
          bank_name: string
          branch_number: string
          created_at: string
          id: string
          project_execution_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_holder_document: string
          account_holder_name: string
          account_number: string
          account_type?: string
          bank_code?: string | null
          bank_name: string
          branch_number: string
          created_at?: string
          id?: string
          project_execution_id: string
          updated_at?: string
        }
        Update: {
          account_holder_document?: string
          account_holder_name?: string
          account_number?: string
          account_type?: string
          bank_code?: string | null
          bank_name?: string
          branch_number?: string
          created_at?: string
          id?: string
          project_execution_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      project_executions: {
        Row: {
          created_at: string
          created_by: string
          edital_id: string
          end_date: string | null
          id: string
          organization_id: string
          proposal_id: string
          start_date: string | null
          status: string
          title: string | null
          total_budget: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          edital_id: string
          end_date?: string | null
          id?: string
          organization_id: string
          proposal_id: string
          start_date?: string | null
          status?: string
          title?: string | null
          total_budget?: number | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          edital_id?: string
          end_date?: string | null
          id?: string
          organization_id?: string
          proposal_id?: string
          start_date?: string | null
          status?: string
          title?: string | null
          total_budget?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      project_expenses: {
        Row: {
          category: string | null
          created_at: string
          created_by: string
          description: string
          id: string
          invoice_number: string | null
          issue_date: string | null
          notes: string | null
          project_execution_id: string
          status: string
          supplier_document: string | null
          supplier_name: string | null
          total_value: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          created_at?: string
          created_by: string
          description: string
          id?: string
          invoice_number?: string | null
          issue_date?: string | null
          notes?: string | null
          project_execution_id: string
          status?: string
          supplier_document?: string | null
          supplier_name?: string | null
          total_value?: number
          updated_at?: string
        }
        Update: {
          category?: string | null
          created_at?: string
          created_by?: string
          description?: string
          id?: string
          invoice_number?: string | null
          issue_date?: string | null
          notes?: string | null
          project_execution_id?: string
          status?: string
          supplier_document?: string | null
          supplier_name?: string | null
          total_value?: number
          updated_at?: string
        }
        Relationships: []
      }
      project_refunds: {
        Row: {
          amount: number
          created_at: string
          created_by: string
          description: string
          id: string
          project_execution_id: string
          reason: string | null
          refund_date: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          created_at?: string
          created_by: string
          description: string
          id?: string
          project_execution_id: string
          reason?: string | null
          refund_date?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string
          description?: string
          id?: string
          project_execution_id?: string
          reason?: string | null
          refund_date?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      proposal_answers: {
        Row: {
          answers_json: NonNullable<Json>
          id: string
          proposal_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answers_json?: NonNullable<Json>
          id?: string
          proposal_id: string
          updated_at?: string
        }
        Update: {
          answers_json?: NonNullable<Json>
          id?: string
          proposal_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      proposal_decisions: {
        Row: {
          decided_at: string
          decided_by: string
          decision: string
          id: string
          justification: string | null
          proposal_id: string
        }
        ComputedFields: never
        Insert: {
          decided_at?: string
          decided_by: string
          decision: string
          id?: string
          justification?: string | null
          proposal_id: string
        }
        Update: {
          decided_at?: string
          decided_by?: string
          decision?: string
          id?: string
          justification?: string | null
          proposal_id?: string
        }
        Relationships: []
      }
      proposal_files: {
        Row: {
          file_path: string
          file_type: string | null
          id: string
          proposal_id: string
          uploaded_at: string
        }
        ComputedFields: never
        Insert: {
          file_path: string
          file_type?: string | null
          id?: string
          proposal_id: string
          uploaded_at?: string
        }
        Update: {
          file_path?: string
          file_type?: string | null
          id?: string
          proposal_id?: string
          uploaded_at?: string
        }
        Relationships: []
      }
      proposal_reviewer_conflicts: {
        Row: {
          created_at: string
          edital_id: string
          id: string
          org_id: string
          proposal_id: string
          reason: string | null
          reviewer_user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          edital_id: string
          id?: string
          org_id: string
          proposal_id: string
          reason?: string | null
          reviewer_user_id: string
        }
        Update: {
          created_at?: string
          edital_id?: string
          id?: string
          org_id?: string
          proposal_id?: string
          reason?: string | null
          reviewer_user_id?: string
        }
        Relationships: []
      }
      proposals: {
        Row: {
          blind_code: string | null
          blind_code_generated_at: string | null
          created_at: string
          edital_id: string
          id: string
          knowledge_area_id: string | null
          organization_id: string
          proponente_user_id: string
          status: Database["public"]["Enums"]["proposal_status"]
          submitted_at: string | null
        }
        ComputedFields: never
        Insert: {
          blind_code?: string | null
          blind_code_generated_at?: string | null
          created_at?: string
          edital_id: string
          id?: string
          knowledge_area_id?: string | null
          organization_id: string
          proponente_user_id: string
          status?: Database["public"]["Enums"]["proposal_status"]
          submitted_at?: string | null
        }
        Update: {
          blind_code?: string | null
          blind_code_generated_at?: string | null
          created_at?: string
          edital_id?: string
          id?: string
          knowledge_area_id?: string | null
          organization_id?: string
          proponente_user_id?: string
          status?: Database["public"]["Enums"]["proposal_status"]
          submitted_at?: string | null
        }
        Relationships: []
      }
      reconciliations: {
        Row: {
          bank_transaction_id: string
          decided_at: string | null
          decided_by: string | null
          expense_id: string | null
          id: string
          match_rule: string | null
          notes: string | null
          project_execution_id: string
          refund_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          bank_transaction_id: string
          decided_at?: string | null
          decided_by?: string | null
          expense_id?: string | null
          id?: string
          match_rule?: string | null
          notes?: string | null
          project_execution_id: string
          refund_id?: string | null
          status?: string
        }
        Update: {
          bank_transaction_id?: string
          decided_at?: string | null
          decided_by?: string | null
          expense_id?: string | null
          id?: string
          match_rule?: string | null
          notes?: string | null
          project_execution_id?: string
          refund_id?: string | null
          status?: string
        }
        Relationships: []
      }
      review_assignments: {
        Row: {
          assigned_at: string
          assigned_by: string
          conflict_declared: boolean
          conflict_reason: string | null
          id: string
          proposal_id: string
          reviewer_user_id: string
          status: string
          submitted_at: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_at?: string
          assigned_by: string
          conflict_declared?: boolean
          conflict_reason?: string | null
          id?: string
          proposal_id: string
          reviewer_user_id: string
          status?: string
          submitted_at?: string | null
        }
        Update: {
          assigned_at?: string
          assigned_by?: string
          conflict_declared?: boolean
          conflict_reason?: string | null
          id?: string
          proposal_id?: string
          reviewer_user_id?: string
          status?: string
          submitted_at?: string | null
        }
        Relationships: []
      }
      review_scores: {
        Row: {
          comment: string | null
          criteria_id: string
          id: string
          review_id: string
          score: number
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          criteria_id: string
          id?: string
          review_id: string
          score: number
        }
        Update: {
          comment?: string | null
          criteria_id?: string
          id?: string
          review_id?: string
          score?: number
        }
        Relationships: []
      }
      reviewer_conflicts: {
        Row: {
          conflict_type: string
          declared_at: string
          declared_by: string | null
          description: string | null
          id: string
          org_id: string
          reviewer_id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          conflict_type?: string
          declared_at?: string
          declared_by?: string | null
          description?: string | null
          id?: string
          org_id: string
          reviewer_id: string
          user_id?: string | null
        }
        Update: {
          conflict_type?: string
          declared_at?: string
          declared_by?: string | null
          description?: string | null
          id?: string
          org_id?: string
          reviewer_id?: string
          user_id?: string | null
        }
        Relationships: []
      }
      reviewer_invites: {
        Row: {
          areas: Json | null
          created_at: string
          email: string
          expires_at: string
          full_name: string | null
          id: string
          institution: string | null
          institution_custom_name: string | null
          institution_id: string | null
          institution_type: string | null
          invite_code: string | null
          keywords: string[] | null
          lattes_url: string | null
          orcid: string | null
          org_id: string
          reviewer_id: string | null
          token_hash: string | null
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          areas?: Json | null
          created_at?: string
          email: string
          expires_at: string
          full_name?: string | null
          id?: string
          institution?: string | null
          institution_custom_name?: string | null
          institution_id?: string | null
          institution_type?: string | null
          invite_code?: string | null
          keywords?: string[] | null
          lattes_url?: string | null
          orcid?: string | null
          org_id: string
          reviewer_id?: string | null
          token_hash?: string | null
          used_at?: string | null
        }
        Update: {
          areas?: Json | null
          created_at?: string
          email?: string
          expires_at?: string
          full_name?: string | null
          id?: string
          institution?: string | null
          institution_custom_name?: string | null
          institution_id?: string | null
          institution_type?: string | null
          invite_code?: string | null
          keywords?: string[] | null
          lattes_url?: string | null
          orcid?: string | null
          org_id?: string
          reviewer_id?: string | null
          token_hash?: string | null
          used_at?: string | null
        }
        Relationships: []
      }
      reviewer_profiles: {
        Row: {
          accepted_at: string | null
          areas: NonNullable<Json>
          bio: string | null
          created_at: string
          first_terms_accepted_at: string | null
          id: string
          keywords: string[] | null
          orcid: string | null
          org_id: string
          terms_version: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          areas?: NonNullable<Json>
          bio?: string | null
          created_at?: string
          first_terms_accepted_at?: string | null
          id?: string
          keywords?: string[] | null
          orcid?: string | null
          org_id: string
          terms_version?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          accepted_at?: string | null
          areas?: NonNullable<Json>
          bio?: string | null
          created_at?: string
          first_terms_accepted_at?: string | null
          id?: string
          keywords?: string[] | null
          orcid?: string | null
          org_id?: string
          terms_version?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      reviewers: {
        Row: {
          accepted_at: string | null
          areas: NonNullable<Json>
          bio: string | null
          cpf_hash: string | null
          cpf_last4: string | null
          created_at: string
          email: string
          first_terms_accepted_at: string | null
          full_name: string
          id: string
          institution: string
          institution_custom_name: string | null
          institution_id: string | null
          institution_type: string | null
          invited_at: string | null
          keywords: string[] | null
          lattes_url: string | null
          orcid: string | null
          org_id: string
          status: string
          terms_version: string | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          areas?: NonNullable<Json>
          bio?: string | null
          cpf_hash?: string | null
          cpf_last4?: string | null
          created_at?: string
          email: string
          first_terms_accepted_at?: string | null
          full_name: string
          id?: string
          institution: string
          institution_custom_name?: string | null
          institution_id?: string | null
          institution_type?: string | null
          invited_at?: string | null
          keywords?: string[] | null
          lattes_url?: string | null
          orcid?: string | null
          org_id: string
          status?: string
          terms_version?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          accepted_at?: string | null
          areas?: NonNullable<Json>
          bio?: string | null
          cpf_hash?: string | null
          cpf_last4?: string | null
          created_at?: string
          email?: string
          first_terms_accepted_at?: string | null
          full_name?: string
          id?: string
          institution?: string
          institution_custom_name?: string | null
          institution_id?: string | null
          institution_type?: string | null
          invited_at?: string | null
          keywords?: string[] | null
          lattes_url?: string | null
          orcid?: string | null
          org_id?: string
          status?: string
          terms_version?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      reviews: {
        Row: {
          assignment_id: string
          comments_to_committee: string | null
          created_at: string
          id: string
          overall_score: number | null
          proposal_id: string
          recommendation: string | null
          reviewer_user_id: string
          submitted_at: string | null
        }
        ComputedFields: never
        Insert: {
          assignment_id: string
          comments_to_committee?: string | null
          created_at?: string
          id?: string
          overall_score?: number | null
          proposal_id: string
          recommendation?: string | null
          reviewer_user_id: string
          submitted_at?: string | null
        }
        Update: {
          assignment_id?: string
          comments_to_committee?: string | null
          created_at?: string
          id?: string
          overall_score?: number | null
          proposal_id?: string
          recommendation?: string | null
          reviewer_user_id?: string
          submitted_at?: string | null
        }
        Relationships: []
      }
      scoring_criteria: {
        Row: {
          created_at: string
          description: string | null
          edital_id: string
          id: string
          max_score: number
          name: string
          sort_order: number
          weight: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          edital_id: string
          id?: string
          max_score?: number
          name: string
          sort_order?: number
          weight?: number
        }
        Update: {
          created_at?: string
          description?: string | null
          edital_id?: string
          id?: string
          max_score?: number
          name?: string
          sort_order?: number
          weight?: number
        }
        Relationships: []
      }
      sd_divergences: {
        Row: {
          created_at: string
          description: string
          enrollment: string | null
          field: string
          id: string
          organization_id: string
          person_kind: string
          person_name: string | null
          resolution_note: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          enrollment?: string | null
          field: string
          id?: string
          organization_id: string
          person_kind: string
          person_name?: string | null
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string
          enrollment?: string | null
          field?: string
          id?: string
          organization_id?: string
          person_kind?: string
          person_name?: string | null
          resolution_note?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sd_divergences_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      sd_faculty: {
        Row: {
          absent_in_last_import: boolean
          bond_deadline: string | null
          bond_start: string | null
          can_advise: boolean
          contract_type: string | null
          created_at: string
          enrollment: string
          full_name: string
          id: string
          last_import_id: string | null
          organization_id: string
          personal_email: string | null
          phone: string | null
          source_period: string | null
          status: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          absent_in_last_import?: boolean
          bond_deadline?: string | null
          bond_start?: string | null
          can_advise?: boolean
          contract_type?: string | null
          created_at?: string
          enrollment: string
          full_name: string
          id?: string
          last_import_id?: string | null
          organization_id: string
          personal_email?: string | null
          phone?: string | null
          source_period?: string | null
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          absent_in_last_import?: boolean
          bond_deadline?: string | null
          bond_start?: string | null
          can_advise?: boolean
          contract_type?: string | null
          created_at?: string
          enrollment?: string
          full_name?: string
          id?: string
          last_import_id?: string | null
          organization_id?: string
          personal_email?: string | null
          phone?: string | null
          source_period?: string | null
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sd_faculty_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      sd_faculty_programs: {
        Row: {
          faculty_id: string
          id: string
          organization_id: string
          program_id: string
          relationship_type: string | null
        }
        ComputedFields: never
        Insert: {
          faculty_id: string
          id?: string
          organization_id: string
          program_id: string
          relationship_type?: string | null
        }
        Update: {
          faculty_id?: string
          id?: string
          organization_id?: string
          program_id?: string
          relationship_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sd_faculty_programs_faculty_id_fkey"
            columns: ["faculty_id"]
            isOneToOne: false
            referencedRelation: "sd_faculty"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sd_faculty_programs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sd_faculty_programs_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "sd_programs"
            referencedColumns: ["id"]
          },
        ]
      }
      sd_first_access_attempts: {
        Row: {
          created_at: string
          id: string
          ip: string | null
          matricula: string
          success: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          ip?: string | null
          matricula: string
          success?: boolean
        }
        Update: {
          created_at?: string
          id?: string
          ip?: string | null
          matricula?: string
          success?: boolean
        }
        Relationships: []
      }
      sd_group_members: {
        Row: {
          created_at: string
          group_id: string
          id: string
          organization_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          group_id: string
          id?: string
          organization_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          group_id?: string
          id?: string
          organization_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sd_group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "sd_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sd_group_members_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      sd_groups: {
        Row: {
          code: string
          created_at: string
          description: string | null
          email: string | null
          id: string
          is_active: boolean
          name: string
          organization_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          description?: string | null
          email?: string | null
          id?: string
          is_active?: boolean
          name: string
          organization_id: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          description?: string | null
          email?: string | null
          id?: string
          is_active?: boolean
          name?: string
          organization_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sd_groups_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      sd_import_records: {
        Row: {
          after_data: Json | null
          before_data: Json | null
          created_at: string
          enrollment: string | null
          id: string
          import_id: string
          message: string | null
          organization_id: string
          outcome: string
        }
        ComputedFields: never
        Insert: {
          after_data?: Json | null
          before_data?: Json | null
          created_at?: string
          enrollment?: string | null
          id?: string
          import_id: string
          message?: string | null
          organization_id: string
          outcome: string
        }
        Update: {
          after_data?: Json | null
          before_data?: Json | null
          created_at?: string
          enrollment?: string | null
          id?: string
          import_id?: string
          message?: string | null
          organization_id?: string
          outcome?: string
        }
        Relationships: [
          {
            foreignKeyName: "sd_import_records_import_id_fkey"
            columns: ["import_id"]
            isOneToOne: false
            referencedRelation: "sd_imports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sd_import_records_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      sd_imports: {
        Row: {
          absent_count: number
          base_type: string
          changed_count: number
          created_at: string
          error_count: number
          file_name: string
          id: string
          imported_by: string
          new_count: number
          organization_id: string
          period: string | null
          program_id: string | null
          status: string
          storage_path: string | null
          summary: Json | null
          total_count: number
          unchanged_count: number
        }
        ComputedFields: never
        Insert: {
          absent_count?: number
          base_type: string
          changed_count?: number
          created_at?: string
          error_count?: number
          file_name: string
          id?: string
          imported_by?: string
          new_count?: number
          organization_id: string
          period?: string | null
          program_id?: string | null
          status?: string
          storage_path?: string | null
          summary?: Json | null
          total_count?: number
          unchanged_count?: number
        }
        Update: {
          absent_count?: number
          base_type?: string
          changed_count?: number
          created_at?: string
          error_count?: number
          file_name?: string
          id?: string
          imported_by?: string
          new_count?: number
          organization_id?: string
          period?: string | null
          program_id?: string | null
          status?: string
          storage_path?: string | null
          summary?: Json | null
          total_count?: number
          unchanged_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "sd_imports_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sd_imports_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "sd_programs"
            referencedColumns: ["id"]
          },
        ]
      }
      sd_members: {
        Row: {
          created_at: string
          id: string
          organization_id: string
          role: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          organization_id: string
          role?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          organization_id?: string
          role?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sd_members_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      sd_notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          organization_id: string
          read_at: string | null
          request_id: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          organization_id: string
          read_at?: string | null
          request_id?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          organization_id?: string
          read_at?: string | null
          request_id?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sd_notifications_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sd_notifications_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "sd_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      sd_programs: {
        Row: {
          created_at: string
          id: string
          name: string
          organization_id: string
          sigla: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          organization_id: string
          sigla?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          organization_id?: string
          sigla?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sd_programs_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      sd_request_events: {
        Row: {
          action: string
          actor_name: string | null
          actor_user_id: string | null
          created_at: string
          from_group_id: string | null
          id: string
          note: string | null
          organization_id: string
          request_id: string
          to_group_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_name?: string | null
          actor_user_id?: string | null
          created_at?: string
          from_group_id?: string | null
          id?: string
          note?: string | null
          organization_id: string
          request_id: string
          to_group_id?: string | null
        }
        Update: {
          action?: string
          actor_name?: string | null
          actor_user_id?: string | null
          created_at?: string
          from_group_id?: string | null
          id?: string
          note?: string | null
          organization_id?: string
          request_id?: string
          to_group_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sd_request_events_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "sd_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      sd_request_versions: {
        Row: {
          changed_by: string
          created_at: string
          cycle: number
          field: string
          id: string
          new_value: string | null
          old_value: string | null
          organization_id: string
          request_id: string
        }
        ComputedFields: never
        Insert: {
          changed_by: string
          created_at?: string
          cycle: number
          field: string
          id?: string
          new_value?: string | null
          old_value?: string | null
          organization_id: string
          request_id: string
        }
        Update: {
          changed_by?: string
          created_at?: string
          cycle?: number
          field?: string
          id?: string
          new_value?: string | null
          old_value?: string | null
          organization_id?: string
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sd_request_versions_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "sd_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      sd_requests: {
        Row: {
          correction_cycle: number
          correction_fields: string[] | null
          correction_note: string | null
          correction_requested_at: string | null
          correction_requested_by: string | null
          correction_return_group_id: string | null
          created_at: string
          current_group_id: string | null
          form_data: NonNullable<Json>
          id: string
          organization_id: string
          protocol: string | null
          requester_email: string | null
          requester_enrollment: string
          requester_kind: string
          requester_name: string
          requester_program: string | null
          requester_user_id: string
          resubmitted_at: string | null
          service_id: string
          stage_entered_at: string
          status: string
          step_index: number
          terms_accepted_at: string | null
          terms_hash: string | null
          updated_at: string
          vpn_conf_path: string | null
          vpn_email_sent_at: string | null
          vpn_ip: string | null
          vpn_peer_key: string | null
          vpn_released_at: string | null
          vpn_released_by: string | null
          vpn_status: string | null
          vpn_tech_note: string | null
          vpn_valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          correction_cycle?: number
          correction_fields?: string[] | null
          correction_note?: string | null
          correction_requested_at?: string | null
          correction_requested_by?: string | null
          correction_return_group_id?: string | null
          created_at?: string
          current_group_id?: string | null
          form_data?: NonNullable<Json>
          id?: string
          organization_id: string
          protocol?: string | null
          requester_email?: string | null
          requester_enrollment: string
          requester_kind: string
          requester_name: string
          requester_program?: string | null
          requester_user_id: string
          resubmitted_at?: string | null
          service_id: string
          stage_entered_at?: string
          status?: string
          step_index?: number
          terms_accepted_at?: string | null
          terms_hash?: string | null
          updated_at?: string
          vpn_conf_path?: string | null
          vpn_email_sent_at?: string | null
          vpn_ip?: string | null
          vpn_peer_key?: string | null
          vpn_released_at?: string | null
          vpn_released_by?: string | null
          vpn_status?: string | null
          vpn_tech_note?: string | null
          vpn_valid_until?: string | null
        }
        Update: {
          correction_cycle?: number
          correction_fields?: string[] | null
          correction_note?: string | null
          correction_requested_at?: string | null
          correction_requested_by?: string | null
          correction_return_group_id?: string | null
          created_at?: string
          current_group_id?: string | null
          form_data?: NonNullable<Json>
          id?: string
          organization_id?: string
          protocol?: string | null
          requester_email?: string | null
          requester_enrollment?: string
          requester_kind?: string
          requester_name?: string
          requester_program?: string | null
          requester_user_id?: string
          resubmitted_at?: string | null
          service_id?: string
          stage_entered_at?: string
          status?: string
          step_index?: number
          terms_accepted_at?: string | null
          terms_hash?: string | null
          updated_at?: string
          vpn_conf_path?: string | null
          vpn_email_sent_at?: string | null
          vpn_ip?: string | null
          vpn_peer_key?: string | null
          vpn_released_at?: string | null
          vpn_released_by?: string | null
          vpn_status?: string | null
          vpn_tech_note?: string | null
          vpn_valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sd_requests_current_group_id_fkey"
            columns: ["current_group_id"]
            isOneToOne: false
            referencedRelation: "sd_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sd_requests_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sd_requests_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "sd_services"
            referencedColumns: ["id"]
          },
        ]
      }
      sd_services: {
        Row: {
          code: string
          created_at: string
          description: string | null
          form_fields: NonNullable<Json>
          id: string
          is_active: boolean
          name: string
          organization_id: string
          steps: NonNullable<Json>
          terms_text: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          description?: string | null
          form_fields?: NonNullable<Json>
          id?: string
          is_active?: boolean
          name: string
          organization_id: string
          steps?: NonNullable<Json>
          terms_text?: string | null
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          description?: string | null
          form_fields?: NonNullable<Json>
          id?: string
          is_active?: boolean
          name?: string
          organization_id?: string
          steps?: NonNullable<Json>
          terms_text?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sd_services_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      sd_settings: {
        Row: {
          created_at: string
          description: string | null
          id: string
          key: string
          organization_id: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          key: string
          organization_id: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          key?: string
          organization_id?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "sd_settings_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      sd_staff: {
        Row: {
          created_at: string
          department: string | null
          email: string | null
          enrollment: string
          full_name: string
          id: string
          organization_id: string
          service_desk_access_active: boolean
          status: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          department?: string | null
          email?: string | null
          enrollment: string
          full_name: string
          id?: string
          organization_id: string
          service_desk_access_active?: boolean
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          department?: string | null
          email?: string | null
          enrollment?: string
          full_name?: string
          id?: string
          organization_id?: string
          service_desk_access_active?: boolean
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sd_staff_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      sd_students: {
        Row: {
          absent_in_last_import: boolean
          advisor_id: string | null
          cpf_hash: string | null
          cpf_last4: string | null
          created_at: string
          current_deadline: string | null
          email: string | null
          enrollment: string
          entry_date: string | null
          expected_end: string | null
          full_name: string
          id: string
          last_import_id: string | null
          level: string
          organization_id: string
          phone: string | null
          program_id: string | null
          regular_deadline: string | null
          scholarship: string | null
          service_desk_access_active: boolean
          source_period: string | null
          status: string
          turma: string | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          absent_in_last_import?: boolean
          advisor_id?: string | null
          cpf_hash?: string | null
          cpf_last4?: string | null
          created_at?: string
          current_deadline?: string | null
          email?: string | null
          enrollment: string
          entry_date?: string | null
          expected_end?: string | null
          full_name: string
          id?: string
          last_import_id?: string | null
          level: string
          organization_id: string
          phone?: string | null
          program_id?: string | null
          regular_deadline?: string | null
          scholarship?: string | null
          service_desk_access_active?: boolean
          source_period?: string | null
          status?: string
          turma?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          absent_in_last_import?: boolean
          advisor_id?: string | null
          cpf_hash?: string | null
          cpf_last4?: string | null
          created_at?: string
          current_deadline?: string | null
          email?: string | null
          enrollment?: string
          entry_date?: string | null
          expected_end?: string | null
          full_name?: string
          id?: string
          last_import_id?: string | null
          level?: string
          organization_id?: string
          phone?: string | null
          program_id?: string | null
          regular_deadline?: string | null
          scholarship?: string | null
          service_desk_access_active?: boolean
          source_period?: string | null
          status?: string
          turma?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sd_students_advisor_id_fkey"
            columns: ["advisor_id"]
            isOneToOne: false
            referencedRelation: "sd_faculty"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sd_students_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sd_students_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "sd_programs"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      submissions_blind: {
        Row: {
          blind_code: string | null
          blind_review_enabled: boolean | null
          created_at: string | null
          edital_id: string | null
          edital_title: string | null
          knowledge_area_id: string | null
          knowledge_area_name: string | null
          proposal_content: Json | null
          review_deadline: string | null
          status: Database["public"]["Enums"]["proposal_status"] | null
          submission_id: string | null
          submitted_at: string | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      create_demonstration_request: {
        Args: {
          p_email: string
          p_id: string
          p_institution: string
          p_message: string
          p_module: string
          p_name: string
        }
        Returns: string
      }
      ensure_default_membership: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      find_profile_by_email: {
        Args: { _email: string }
        Returns: {
          email: string
          fomento_org_id: string
          fomento_role: string
          full_name: string
          user_id: string
        }[]
      }
      generate_fomento_processo: { Args: { _org_id: string }; Returns: string }
      generate_form_code: { Args: { p_org_id: string }; Returns: string }
      generate_submission_protocol: {
        Args: { p_edital_id: string }
        Returns: string
      }
      get_anonymized_proposal: {
        Args: { p_assignment_id: string }
        Returns: Json
      }
      get_proposal_anonymous_id: {
        Args: { p_proposal_id: string }
        Returns: string
      }
      get_user_org_id: { Args: { _user_id: string }; Returns: string }
      get_user_org_role: {
        Args: { _user_id: string }
        Returns: Database["public"]["Enums"]["app_role"]
      }
      has_fomento_access: { Args: { _user_id: string }; Returns: boolean }
      has_fomento_admin: { Args: { _user_id: string }; Returns: boolean }
      has_fomento_write_access: { Args: { _user_id: string }; Returns: boolean }
      has_org_role: {
        Args: {
          _org_id: string
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_org_member: {
        Args: { _org_id: string; _user_id: string }
        Returns: boolean
      }
      is_reviewer_assigned: {
        Args: { _proposal_id: string; _user_id: string }
        Returns: boolean
      }
      list_fomento_users: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          fomento_role: string
          full_name: string
          user_id: string
        }[]
      }
      lookup_email_by_cpf_hash: {
        Args: { p_cpf_hash: string }
        Returns: string
      }
      normalize_ppg: { Args: { _value: string }; Returns: string }
      oe_confirmar_vinculo_telegram: {
        Args: { p_chat_id: string; p_token: string }
        Returns: string
      }
      oe_desconectar_telegram: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      oe_gerar_vinculo_telegram: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      oe_is_curador: { Args: Record<PropertyKey, never>; Returns: boolean }
      oe_is_curador_org: { Args: { org: string }; Returns: boolean }
      oe_membro_org: { Args: { org: string }; Returns: boolean }
      oe_status_telegram: { Args: Record<PropertyKey, never>; Returns: Json }
      sd_advance_request: {
        Args: { _action: string; _id: string; _note: string }
        Returns: undefined
      }
      sd_check_vpn_eligibility: {
        Args: { _enrollment: string }
        Returns: {
          eligible: boolean
          found: boolean
          role: string
        }[]
      }
      sd_create_request: {
        Args: { _form?: Json; _service_id: string; _terms_hash: string }
        Returns: string
      }
      sd_has_role: {
        Args: { _org_id: string; _role: string; _user_id: string }
        Returns: boolean
      }
      sd_in_group: {
        Args: { _group_id: string; _user_id: string }
        Returns: boolean
      }
      sd_is_admin: {
        Args: { _org_id: string; _user_id: string }
        Returns: boolean
      }
      sd_is_advisor_of: {
        Args: { _advisor_id: string; _user_id: string }
        Returns: boolean
      }
      sd_is_faculty_self: {
        Args: { _faculty_id: string; _user_id: string }
        Returns: boolean
      }
      sd_is_member: {
        Args: { _org_id: string; _user_id: string }
        Returns: boolean
      }
      sd_is_self_person: {
        Args: { _org_id: string; _user_id: string }
        Returns: boolean
      }
      sd_is_superadmin: { Args: { _user_id: string }; Returns: boolean }
      sd_me: { Args: Record<PropertyKey, never>; Returns: Json }
      sd_members_signup_status: {
        Args: { _org_id: string }
        Returns: {
          has_signed_in: boolean
          user_id: string
        }[]
      }
      sd_release_vpn: {
        Args: {
          _id: string
          _ip: string
          _note: string
          _path: string
          _peer_key: string
        }
        Returns: undefined
      }
      sd_report_divergence: {
        Args: { _description: string; _field: string }
        Returns: string
      }
      sd_request_correction: {
        Args: { _fields: string[]; _id: string; _note: string }
        Returns: undefined
      }
      sd_resolve_divergence: {
        Args: { _id: string; _note: string }
        Returns: undefined
      }
      sd_resubmit_request: {
        Args: { _form: Json; _id: string }
        Returns: undefined
      }
      sd_update_my_contact: {
        Args: { _email: string; _phone: string }
        Returns: undefined
      }
      set_fomento_role: {
        Args: { _role: string; _target_user_id: string }
        Returns: undefined
      }
      staff_email_domain_ok: {
        Args: { _org_id: string; _user_id: string }
        Returns: boolean
      }
    }
    Enums: {
      app_role:
        | "icca_admin"
        | "org_admin"
        | "edital_manager"
        | "proponente"
        | "reviewer"
      edital_status:
        | "draft"
        | "published"
        | "closed"
        | "em_avaliacao"
        | "resultado_preliminar"
        | "resultado_final"
        | "homologado"
        | "outorgado"
        | "cancelado"
      field_type:
        | "text"
        | "textarea"
        | "number"
        | "date"
        | "file"
        | "single_select"
        | "multi_select"
        | "checkbox"
        | "radio"
        | "email"
        | "url"
        | "phone"
        | "currency"
      form_status: "draft" | "published" | "archived"
      proposal_status:
        | "draft"
        | "submitted"
        | "under_review"
        | "accepted"
        | "rejected"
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
      app_role: [
        "icca_admin",
        "org_admin",
        "edital_manager",
        "proponente",
        "reviewer",
      ],
      edital_status: [
        "draft",
        "published",
        "closed",
        "em_avaliacao",
        "resultado_preliminar",
        "resultado_final",
        "homologado",
        "outorgado",
        "cancelado",
      ],
      field_type: [
        "text",
        "textarea",
        "number",
        "date",
        "file",
        "single_select",
        "multi_select",
        "checkbox",
        "radio",
        "email",
        "url",
        "phone",
        "currency",
      ],
      form_status: ["draft", "published", "archived"],
      proposal_status: [
        "draft",
        "submitted",
        "under_review",
        "accepted",
        "rejected",
      ],
    },
  },
} as const
