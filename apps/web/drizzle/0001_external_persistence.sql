CREATE TABLE "accounts" (
	"user_id" varchar(255) NOT NULL,
	"type" varchar(255) NOT NULL,
	"provider" varchar(255) NOT NULL,
	"provider_account_id" varchar(255) NOT NULL,
	"refresh_token" text,
	"access_token" text,
	"expires_at" integer,
	"token_type" varchar(255),
	"scope" text,
	"id_token" text,
	"session_state" varchar(255),
	CONSTRAINT "accounts_provider_provider_account_id_pk" PRIMARY KEY("provider","provider_account_id")
);
--> statement-breakpoint
CREATE TABLE "app_state_records" (
	"collection" text NOT NULL,
	"record_id" text NOT NULL,
	"payload" jsonb NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "app_state_records_collection_record_id_pk" PRIMARY KEY("collection","record_id")
);
--> statement-breakpoint
CREATE TABLE "auto_saves" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text,
	"module_key" text NOT NULL,
	"data" jsonb NOT NULL,
	"data_hash" text NOT NULL,
	"version" text DEFAULT '1.0',
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now(),
	"expires_at" timestamp with time zone,
	"synced" boolean DEFAULT false
);
--> statement-breakpoint
CREATE TABLE "cost_allocations" (
	"id" text PRIMARY KEY NOT NULL,
	"batch_id" text NOT NULL,
	"ref_type" text DEFAULT '',
	"ref_id" text DEFAULT '',
	"sku" text NOT NULL,
	"basis" text NOT NULL,
	"basis_value" numeric(20, 6) DEFAULT '0' NOT NULL,
	"ratio" numeric(20, 6) DEFAULT '0' NOT NULL,
	"allocated" numeric(20, 6) DEFAULT '0' NOT NULL,
	"currency" text DEFAULT 'CNY' NOT NULL,
	"created_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "diligence_reports" (
	"id" text PRIMARY KEY NOT NULL,
	"company_name" text NOT NULL,
	"country" text,
	"industry" text,
	"risk_level" text DEFAULT 'medium',
	"score" integer DEFAULT 0,
	"summary" text,
	"status" text DEFAULT 'processing',
	"created_at" timestamp with time zone,
	"raw_content" text,
	"details" jsonb,
	"basic_info" jsonb,
	"recommendation" text,
	"risk_warning" text,
	"verified_data" jsonb,
	"data_sources" jsonb,
	"verification_status" text DEFAULT 'none'
);
--> statement-breakpoint
CREATE TABLE "finance_documents" (
	"id" text PRIMARY KEY NOT NULL,
	"doc_number" text NOT NULL,
	"type" text NOT NULL,
	"ref_type" text DEFAULT '',
	"ref_id" text DEFAULT '',
	"sku" text,
	"currency" text DEFAULT 'CNY' NOT NULL,
	"exchange_rate" numeric(20, 6) DEFAULT '1' NOT NULL,
	"amount" numeric(20, 6) DEFAULT '0' NOT NULL,
	"base_amount" numeric(20, 6) DEFAULT '0' NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"note" text,
	"occurred_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "gray_cutovers" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text NOT NULL,
	"stage" text NOT NULL,
	"inventory_snapshot_at" timestamp with time zone,
	"inventory_item_count" integer DEFAULT 0 NOT NULL,
	"ledger_max_seq" integer DEFAULT 0 NOT NULL,
	"note" text DEFAULT '',
	"operator" text,
	"created_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "gray_dead_letters" (
	"id" text PRIMARY KEY NOT NULL,
	"idempotency_key" text NOT NULL,
	"dimension" text NOT NULL,
	"payload" jsonb NOT NULL,
	"error" text NOT NULL,
	"attempts" integer DEFAULT 1 NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"last_attempt_at" timestamp with time zone,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "gray_flags" (
	"key" text PRIMARY KEY NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"percent" integer,
	"tenant_allowlist" jsonb DEFAULT '[]'::jsonb,
	"tenant_blocklist" jsonb DEFAULT '[]'::jsonb,
	"shop_allowlist" jsonb DEFAULT '[]'::jsonb,
	"warehouse_allowlist" jsonb DEFAULT '[]'::jsonb,
	"updated_by" text,
	"created_at" timestamp with time zone,
	"updated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "gray_metric_snapshots" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text DEFAULT '',
	"stage" text DEFAULT 'S0' NOT NULL,
	"order_success_rate" numeric(20, 6) DEFAULT '0' NOT NULL,
	"inventory_diff_rate" numeric(20, 6) DEFAULT '0' NOT NULL,
	"finance_diff_rate" numeric(20, 6) DEFAULT '0' NOT NULL,
	"duplicate_documents" integer DEFAULT 0 NOT NULL,
	"interface_error_rate" numeric(20, 6) DEFAULT '0' NOT NULL,
	"manual_rate" numeric(20, 6) DEFAULT '0' NOT NULL,
	"backfill_documents" integer DEFAULT 0 NOT NULL,
	"verdict" text DEFAULT 'pass' NOT NULL,
	"breaches" jsonb DEFAULT '[]'::jsonb,
	"window_start" timestamp with time zone,
	"window_end" timestamp with time zone,
	"taken_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "gray_rollback_events" (
	"id" text PRIMARY KEY NOT NULL,
	"tenant_id" text DEFAULT '',
	"from_stage" text NOT NULL,
	"to_stage" text NOT NULL,
	"action" text NOT NULL,
	"reason" text NOT NULL,
	"metric_snapshot_id" text,
	"operator" text,
	"created_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "gray_shadow_diffs" (
	"id" text PRIMARY KEY NOT NULL,
	"run_id" text NOT NULL,
	"dimension" text NOT NULL,
	"biz_key" text NOT NULL,
	"type" text NOT NULL,
	"primary_quantity" numeric(20, 6),
	"shadow_quantity" numeric(20, 6),
	"quantity_diff" numeric(20, 6) DEFAULT '0' NOT NULL,
	"primary_amount" numeric(20, 6),
	"shadow_amount" numeric(20, 6),
	"amount_diff" numeric(20, 6) DEFAULT '0' NOT NULL,
	"detail" text,
	"created_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "gray_shadow_runs" (
	"id" text PRIMARY KEY NOT NULL,
	"dimension" text NOT NULL,
	"primary_count" integer DEFAULT 0 NOT NULL,
	"shadow_count" integer DEFAULT 0 NOT NULL,
	"matched_count" integer DEFAULT 0 NOT NULL,
	"diff_count" integer DEFAULT 0 NOT NULL,
	"diff_rate" numeric(20, 6) DEFAULT '0' NOT NULL,
	"note" text,
	"compared_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "gray_tenant_stages" (
	"tenant_id" text PRIMARY KEY NOT NULL,
	"stage" text DEFAULT 'S0' NOT NULL,
	"percent" integer,
	"reason" text DEFAULT '',
	"updated_by" text,
	"created_at" timestamp with time zone,
	"updated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "inventory_idempotency" (
	"key" text PRIMARY KEY NOT NULL,
	"movement_type" text NOT NULL,
	"sku" text NOT NULL,
	"warehouse_id" text NOT NULL,
	"entry_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "inventory_ledger" (
	"id" text PRIMARY KEY NOT NULL,
	"group_id" text,
	"sku" text NOT NULL,
	"product_id" text,
	"warehouse_id" text NOT NULL,
	"movement_type" text NOT NULL,
	"bucket" text NOT NULL,
	"quantity" numeric(20, 6) NOT NULL,
	"unit_cost" numeric(20, 6) DEFAULT '0',
	"total_cost" numeric(20, 6) DEFAULT '0',
	"batch_no" text,
	"ref_type" text,
	"ref_id" text,
	"operator" text,
	"note" text,
	"occurred_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "inventory_reconciliation_items" (
	"id" text PRIMARY KEY NOT NULL,
	"run_id" text NOT NULL,
	"sku" text NOT NULL,
	"warehouse_id" text NOT NULL,
	"source" text NOT NULL,
	"expected" numeric(20, 6) DEFAULT '0' NOT NULL,
	"actual" numeric(20, 6) DEFAULT '0' NOT NULL,
	"diff" numeric(20, 6) DEFAULT '0' NOT NULL,
	"status" text DEFAULT 'ok' NOT NULL,
	"detail" text
);
--> statement-breakpoint
CREATE TABLE "inventory_reconciliation_runs" (
	"id" text PRIMARY KEY NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"finished_at" timestamp with time zone,
	"status" text DEFAULT 'running' NOT NULL,
	"item_count" integer DEFAULT 0 NOT NULL,
	"mismatch_count" integer DEFAULT 0 NOT NULL,
	"checked_against" text DEFAULT 'both' NOT NULL,
	"note" text
);
--> statement-breakpoint
CREATE TABLE "inventory_snapshots" (
	"id" text PRIMARY KEY NOT NULL,
	"sku" text NOT NULL,
	"warehouse_id" text NOT NULL,
	"on_hand" numeric(20, 6) DEFAULT '0' NOT NULL,
	"reserved" numeric(20, 6) DEFAULT '0' NOT NULL,
	"available" numeric(20, 6) DEFAULT '0' NOT NULL,
	"in_transit" numeric(20, 6) DEFAULT '0' NOT NULL,
	"ledger_max_seq" integer DEFAULT 0 NOT NULL,
	"taken_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "inventory_warehouses" (
	"id" text PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"type" text DEFAULT 'domestic' NOT NULL,
	"country" text DEFAULT '',
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone,
	"updated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "profit_snapshots" (
	"id" text PRIMARY KEY NOT NULL,
	"period" text NOT NULL,
	"sku" text NOT NULL,
	"currency" text DEFAULT 'CNY' NOT NULL,
	"revenue" numeric(20, 6) DEFAULT '0' NOT NULL,
	"product_cost" numeric(20, 6) DEFAULT '0' NOT NULL,
	"first_leg_freight" numeric(20, 6) DEFAULT '0' NOT NULL,
	"gross_profit" numeric(20, 6) DEFAULT '0' NOT NULL,
	"platform_fee" numeric(20, 6) DEFAULT '0' NOT NULL,
	"ad_spend" numeric(20, 6) DEFAULT '0' NOT NULL,
	"storage_fee" numeric(20, 6) DEFAULT '0' NOT NULL,
	"refund" numeric(20, 6) DEFAULT '0' NOT NULL,
	"net_profit" numeric(20, 6) DEFAULT '0' NOT NULL,
	"taken_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "purchase_order_lines" (
	"id" text PRIMARY KEY NOT NULL,
	"order_id" text NOT NULL,
	"sku" text NOT NULL,
	"product_id" text,
	"product_name" text DEFAULT '',
	"quantity" numeric(20, 6) DEFAULT '0' NOT NULL,
	"received_quantity" numeric(20, 6) DEFAULT '0' NOT NULL,
	"unit_price" numeric(20, 6) DEFAULT '0' NOT NULL,
	"amount" numeric(20, 6) DEFAULT '0' NOT NULL,
	"freight" numeric(20, 6) DEFAULT '0' NOT NULL,
	"tariff" numeric(20, 6) DEFAULT '0' NOT NULL,
	"weight" numeric(20, 6) DEFAULT '0' NOT NULL,
	"volume" numeric(20, 6) DEFAULT '0' NOT NULL,
	"batch_no" text,
	"created_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "purchase_order_status_log" (
	"id" text PRIMARY KEY NOT NULL,
	"order_id" text NOT NULL,
	"from_status" text,
	"to_status" text NOT NULL,
	"operator" text,
	"note" text,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "purchase_orders" (
	"id" text PRIMARY KEY NOT NULL,
	"order_number" text NOT NULL,
	"supplier_id" text DEFAULT '',
	"supplier_name" text DEFAULT '',
	"currency" text DEFAULT 'CNY' NOT NULL,
	"exchange_rate" numeric(20, 6) DEFAULT '1' NOT NULL,
	"total_amount" numeric(20, 6) DEFAULT '0' NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"expected_at" timestamp with time zone,
	"warehouse_id" text,
	"notes" text DEFAULT '',
	"created_by" text,
	"idempotency_key" text,
	"created_at" timestamp with time zone,
	"updated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "purchase_receipt_lines" (
	"id" text PRIMARY KEY NOT NULL,
	"receipt_id" text NOT NULL,
	"purchase_order_id" text NOT NULL,
	"line_id" text,
	"sku" text NOT NULL,
	"quantity" numeric(20, 6) DEFAULT '0' NOT NULL,
	"unit_price" numeric(20, 6) DEFAULT '0' NOT NULL,
	"batch_no" text,
	"created_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "purchase_receipts" (
	"id" text PRIMARY KEY NOT NULL,
	"receipt_number" text NOT NULL,
	"purchase_order_id" text NOT NULL,
	"warehouse_id" text NOT NULL,
	"received_at" timestamp with time zone NOT NULL,
	"operator" text,
	"note" text,
	"idempotency_key" text,
	"created_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "rag_keyword_index" (
	"collection" text NOT NULL,
	"keyword" text NOT NULL,
	"vector_id" text NOT NULL,
	"frequency" integer DEFAULT 1,
	CONSTRAINT "rag_keyword_index_collection_keyword_vector_id_pk" PRIMARY KEY("collection","keyword","vector_id")
);
--> statement-breakpoint
CREATE TABLE "rag_vectors" (
	"collection" text NOT NULL,
	"id" text NOT NULL,
	"vector" "bytea" NOT NULL,
	"content" text NOT NULL,
	"document_id" text,
	"document_name" text,
	"chunk_index" integer,
	"start_position" integer,
	"end_position" integer,
	"token_count" integer,
	"metadata" jsonb,
	"created_at" timestamp with time zone DEFAULT now(),
	CONSTRAINT "rag_vectors_collection_id_pk" PRIMARY KEY("collection","id")
);
--> statement-breakpoint
CREATE TABLE "sales_order_lines" (
	"id" text PRIMARY KEY NOT NULL,
	"order_id" text NOT NULL,
	"sku" text NOT NULL,
	"product_id" text,
	"product_name" text DEFAULT '',
	"quantity" numeric(20, 6) DEFAULT '0' NOT NULL,
	"unit_price" numeric(20, 6) DEFAULT '0' NOT NULL,
	"amount" numeric(20, 6) DEFAULT '0' NOT NULL,
	"created_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "sales_order_status_log" (
	"id" text PRIMARY KEY NOT NULL,
	"order_id" text NOT NULL,
	"from_status" text,
	"to_status" text NOT NULL,
	"operator" text,
	"note" text,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sales_orders" (
	"id" text PRIMARY KEY NOT NULL,
	"order_number" text NOT NULL,
	"channel" text DEFAULT 'internal' NOT NULL,
	"shop_id" text DEFAULT '',
	"channel_order_no" text DEFAULT '',
	"customer_id" text DEFAULT '',
	"customer_name" text DEFAULT '',
	"currency" text DEFAULT 'CNY' NOT NULL,
	"exchange_rate" numeric(20, 6) DEFAULT '1' NOT NULL,
	"total_amount" numeric(20, 6) DEFAULT '0' NOT NULL,
	"status" text DEFAULT 'pending_review' NOT NULL,
	"payment_status" text DEFAULT 'unpaid' NOT NULL,
	"warehouse_id" text,
	"shipping_address" text DEFAULT '',
	"notes" text DEFAULT '',
	"idempotency_key" text,
	"created_at" timestamp with time zone,
	"updated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "seed_status" (
	"key" text PRIMARY KEY NOT NULL,
	"value" text,
	"updated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"session_token" varchar(255) PRIMARY KEY NOT NULL,
	"user_id" varchar(255) NOT NULL,
	"expires" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "settlement_allocations" (
	"id" text PRIMARY KEY NOT NULL,
	"settlement_id" text NOT NULL,
	"order_number" text NOT NULL,
	"allocated_amount" numeric(20, 6) DEFAULT '0' NOT NULL,
	"diff" numeric(20, 6) DEFAULT '0' NOT NULL,
	"diff_type" text,
	"status" text DEFAULT 'open' NOT NULL,
	"note" text,
	"created_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "settlements" (
	"id" text PRIMARY KEY NOT NULL,
	"settlement_number" text NOT NULL,
	"channel" text DEFAULT 'internal' NOT NULL,
	"shop_id" text DEFAULT '',
	"period" text DEFAULT '',
	"currency" text DEFAULT 'CNY' NOT NULL,
	"exchange_rate" numeric(20, 6) DEFAULT '1' NOT NULL,
	"total_amount" numeric(20, 6) DEFAULT '0' NOT NULL,
	"settled_at" timestamp with time zone NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"note" text,
	"created_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "shipment_lines" (
	"id" text PRIMARY KEY NOT NULL,
	"shipment_id" text NOT NULL,
	"order_line_id" text,
	"sku" text NOT NULL,
	"quantity" numeric(20, 6) DEFAULT '0' NOT NULL,
	"created_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "shipments" (
	"id" text PRIMARY KEY NOT NULL,
	"shipment_number" text NOT NULL,
	"order_id" text NOT NULL,
	"order_number" text NOT NULL,
	"warehouse_id" text NOT NULL,
	"carrier" text DEFAULT '',
	"tracking_no" text DEFAULT '',
	"status" text DEFAULT 'pending' NOT NULL,
	"shipped_at" timestamp with time zone,
	"delivered_at" timestamp with time zone,
	"notes" text DEFAULT '',
	"idempotency_key" text,
	"created_at" timestamp with time zone,
	"updated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "storage_objects" (
	"id" text PRIMARY KEY NOT NULL,
	"bucket" text NOT NULL,
	"key" text NOT NULL,
	"original_name" text,
	"content_type" text,
	"size" integer,
	"sha256" varchar(64),
	"status" text DEFAULT 'pending' NOT NULL,
	"business_ref" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tracking_events" (
	"id" text PRIMARY KEY NOT NULL,
	"shipment_id" text NOT NULL,
	"tracking_no" text DEFAULT '',
	"status" text NOT NULL,
	"description" text DEFAULT '',
	"occurred_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "trade_customers" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"company" text DEFAULT '',
	"industry" text DEFAULT '',
	"country" text DEFAULT '',
	"email" text DEFAULT '',
	"phone" text DEFAULT '',
	"tier" text DEFAULT 'Standard',
	"total_orders" integer DEFAULT 0,
	"total_amount" numeric(20, 6) DEFAULT '0',
	"status" text DEFAULT 'active',
	"lifecycle_stage" text DEFAULT 'customer',
	"created_at" timestamp with time zone,
	"last_contact" timestamp with time zone,
	"tags" jsonb DEFAULT '[]'::jsonb
);
--> statement-breakpoint
CREATE TABLE "trade_idempotency" (
	"key" text PRIMARY KEY NOT NULL,
	"scope" text NOT NULL,
	"ref_type" text DEFAULT '',
	"ref_id" text DEFAULT '',
	"status" text DEFAULT 'pending' NOT NULL,
	"result" jsonb,
	"error" text,
	"created_at" timestamp with time zone,
	"updated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "trade_orders" (
	"id" text PRIMARY KEY NOT NULL,
	"order_number" text NOT NULL,
	"customer_id" text DEFAULT '',
	"customer_name" text DEFAULT '',
	"items" jsonb DEFAULT '[]'::jsonb,
	"total_amount" numeric(20, 6) DEFAULT '0',
	"status" text DEFAULT 'pending',
	"payment_status" text DEFAULT 'unpaid',
	"shipping_address" text DEFAULT '',
	"notes" text DEFAULT '',
	"created_at" timestamp with time zone,
	"updated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "trade_products" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"sku" text DEFAULT '',
	"category" text DEFAULT '',
	"price" numeric(20, 6) DEFAULT '0',
	"cost" numeric(20, 6) DEFAULT '0',
	"stock" numeric(20, 6) DEFAULT '0',
	"status" text DEFAULT 'active',
	"description" text DEFAULT '',
	"images" jsonb DEFAULT '[]'::jsonb,
	"created_at" timestamp with time zone,
	"updated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "trade_suppliers" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"contact_person" text DEFAULT '',
	"email" text DEFAULT '',
	"phone" text DEFAULT '',
	"address" text DEFAULT '',
	"country" text DEFAULT '',
	"status" text DEFAULT 'active',
	"rating" numeric(20, 6) DEFAULT '0',
	"products" jsonb DEFAULT '[]'::jsonb,
	"notes" text DEFAULT '',
	"created_at" timestamp with time zone,
	"updated_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "verification_tokens" (
	"identifier" varchar(255) NOT NULL,
	"token" varchar(255) NOT NULL,
	"expires" timestamp with time zone NOT NULL,
	CONSTRAINT "verification_tokens_identifier_token_pk" PRIMARY KEY("identifier","token")
);
--> statement-breakpoint
CREATE TABLE "workflow_subscriptions" (
	"id" text PRIMARY KEY NOT NULL,
	"workflow_id" text NOT NULL,
	"event_type" text NOT NULL,
	"webhook_url" text,
	"headers" jsonb,
	"is_active" boolean DEFAULT true,
	"created_at" timestamp with time zone DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX "idx_cost_alloc_batch" ON "cost_allocations" USING btree ("batch_id");--> statement-breakpoint
CREATE INDEX "idx_cost_alloc_ref" ON "cost_allocations" USING btree ("ref_type","ref_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_finance_doc_number" ON "finance_documents" USING btree ("doc_number");--> statement-breakpoint
CREATE INDEX "idx_finance_doc_ref" ON "finance_documents" USING btree ("ref_type","ref_id");--> statement-breakpoint
CREATE INDEX "idx_finance_doc_type" ON "finance_documents" USING btree ("type","status");--> statement-breakpoint
CREATE INDEX "idx_gray_cutover_tenant" ON "gray_cutovers" USING btree ("tenant_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_gray_dl_key" ON "gray_dead_letters" USING btree ("idempotency_key");--> statement-breakpoint
CREATE INDEX "idx_gray_dl_status" ON "gray_dead_letters" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "idx_gray_metric_taken" ON "gray_metric_snapshots" USING btree ("taken_at");--> statement-breakpoint
CREATE INDEX "idx_gray_metric_tenant" ON "gray_metric_snapshots" USING btree ("tenant_id","taken_at");--> statement-breakpoint
CREATE INDEX "idx_gray_rollback_tenant" ON "gray_rollback_events" USING btree ("tenant_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_gray_shadow_diff_run" ON "gray_shadow_diffs" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "idx_gray_shadow_diff_type" ON "gray_shadow_diffs" USING btree ("type");--> statement-breakpoint
CREATE INDEX "idx_gray_shadow_dim" ON "gray_shadow_runs" USING btree ("dimension","compared_at");--> statement-breakpoint
CREATE INDEX "idx_gray_stage_stage" ON "gray_tenant_stages" USING btree ("stage");--> statement-breakpoint
CREATE INDEX "idx_inv_ledger_sku_wh" ON "inventory_ledger" USING btree ("sku","warehouse_id");--> statement-breakpoint
CREATE INDEX "idx_inv_ledger_bucket" ON "inventory_ledger" USING btree ("sku","warehouse_id","bucket");--> statement-breakpoint
CREATE INDEX "idx_inv_ledger_group" ON "inventory_ledger" USING btree ("group_id");--> statement-breakpoint
CREATE INDEX "idx_inv_ledger_occurred" ON "inventory_ledger" USING btree ("occurred_at");--> statement-breakpoint
CREATE INDEX "idx_inv_ledger_ref" ON "inventory_ledger" USING btree ("ref_type","ref_id");--> statement-breakpoint
CREATE INDEX "idx_inv_recon_item_run" ON "inventory_reconciliation_items" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "idx_inv_snapshot_sku_wh" ON "inventory_snapshots" USING btree ("sku","warehouse_id","taken_at");--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_inv_warehouse_code" ON "inventory_warehouses" USING btree ("code");--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_profit_period_sku" ON "profit_snapshots" USING btree ("period","sku");--> statement-breakpoint
CREATE INDEX "idx_profit_taken" ON "profit_snapshots" USING btree ("taken_at");--> statement-breakpoint
CREATE INDEX "idx_purchase_line_order" ON "purchase_order_lines" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "idx_purchase_line_sku" ON "purchase_order_lines" USING btree ("sku");--> statement-breakpoint
CREATE INDEX "idx_purchase_status_order" ON "purchase_order_status_log" USING btree ("order_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_purchase_order_number" ON "purchase_orders" USING btree ("order_number");--> statement-breakpoint
CREATE INDEX "idx_purchase_order_status" ON "purchase_orders" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_purchase_receipt_line_receipt" ON "purchase_receipt_lines" USING btree ("receipt_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_purchase_receipt_number" ON "purchase_receipts" USING btree ("receipt_number");--> statement-breakpoint
CREATE INDEX "idx_purchase_receipt_order" ON "purchase_receipts" USING btree ("purchase_order_id");--> statement-breakpoint
CREATE INDEX "idx_rag_keyword_collection_keyword" ON "rag_keyword_index" USING btree ("collection","keyword");--> statement-breakpoint
CREATE INDEX "idx_rag_vectors_document" ON "rag_vectors" USING btree ("collection","document_id");--> statement-breakpoint
CREATE INDEX "idx_sales_line_order" ON "sales_order_lines" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "idx_sales_line_sku" ON "sales_order_lines" USING btree ("sku");--> statement-breakpoint
CREATE INDEX "idx_sales_status_order" ON "sales_order_status_log" USING btree ("order_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_sales_order_number" ON "sales_orders" USING btree ("order_number");--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_sales_channel_order" ON "sales_orders" USING btree ("channel","shop_id","channel_order_no") WHERE "sales_orders"."channel_order_no" != '';--> statement-breakpoint
CREATE INDEX "idx_sales_order_status" ON "sales_orders" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_sales_order_created" ON "sales_orders" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_settle_alloc_settlement" ON "settlement_allocations" USING btree ("settlement_id");--> statement-breakpoint
CREATE INDEX "idx_settle_alloc_order" ON "settlement_allocations" USING btree ("order_number");--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_settlement_number" ON "settlements" USING btree ("settlement_number");--> statement-breakpoint
CREATE INDEX "idx_shipment_line_shipment" ON "shipment_lines" USING btree ("shipment_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_shipment_number" ON "shipments" USING btree ("shipment_number");--> statement-breakpoint
CREATE INDEX "idx_shipment_order" ON "shipments" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "idx_shipment_status" ON "shipments" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_storage_object_bucket_key" ON "storage_objects" USING btree ("bucket","key");--> statement-breakpoint
CREATE INDEX "idx_storage_object_business_ref" ON "storage_objects" USING btree ("business_ref");--> statement-breakpoint
CREATE INDEX "idx_tracking_shipment" ON "tracking_events" USING btree ("shipment_id","occurred_at");--> statement-breakpoint
CREATE INDEX "idx_trade_idem_scope" ON "trade_idempotency" USING btree ("scope","status");--> statement-breakpoint
CREATE INDEX "wf_sub_workflow_id_idx" ON "workflow_subscriptions" USING btree ("workflow_id");--> statement-breakpoint
CREATE INDEX "wf_sub_event_type_idx" ON "workflow_subscriptions" USING btree ("event_type");