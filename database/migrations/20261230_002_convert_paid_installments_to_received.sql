-- EquipTrack Database Migration
-- Migration: 20261230_002_convert_paid_installments_to_received
-- Purpose: Rename existing Paid installment statuses to Received.
-- Scope: Installment records only. Invoice and Legacy records are untouched.
--
-- Previewed locally on 2026-12-30:
-- PAY-003, PAY-007, PAY-008

UPDATE payments
SET payment_status = 'Received'
WHERE payment_type = 'Installment'
  AND payment_status = 'Paid';