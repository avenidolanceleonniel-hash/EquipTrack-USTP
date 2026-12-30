-- EquipTrack Database Migration
-- Migration: 20261230_001_add_received_payment_status
-- Purpose: Allow Received as an installment transaction status.
--
-- Local database:
-- Already applied and verified on 2026-12-30.
--
-- Production database:
-- NOT YET APPLIED. Verify its current schema before execution.

ALTER TABLE payments
MODIFY COLUMN payment_status
ENUM(
    'Pending',
    'Paid',
    'Received',
    'Partially Paid',
    'Unpaid',
    'Refunded'
)
DEFAULT 'Pending'
NULL;