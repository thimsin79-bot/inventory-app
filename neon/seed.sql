-- ==============================================================================
-- Inventory Management System - Initial Seed Data for Neon
-- Run this in your Neon Console -> SQL Editor after schema.sql
-- ==============================================================================

-- 1. Default Admin User (username: admin, password: password123)
SELECT public.create_login_user('admin', 'password123', 'System Administrator');

-- 2. Categories
INSERT INTO public.categories (id, name, description) VALUES
('C1', 'Stationery', 'Pens, markers, paper, notebooks'),
('C2', 'IT Equipment', 'Laptop, desktop, printer, projector'),
('C3', 'Furniture', 'Desk, chair, cabinet'),
('C4', 'Library', 'Books and learning materials'),
('C5', 'Science Lab', 'Chemicals and lab equipment'),
('C6', 'Sports Equipment', 'Football, volleyball, cones'),
('C7', 'Cleaning Supplies', 'Soap, tissue, sanitizer'),
('C8', 'Electrical Equipment', 'Fans, lights, cables'),
('C9', 'ID Card Supplies', 'PVC cards, ribbon, lanyards')
ON CONFLICT (id) DO NOTHING;

-- 3. Warehouses
INSERT INTO public.warehouses (id, name, location, manager, capacity) VALUES
('WH001', 'Main Store', 'Building A, Ground Floor', 'Mr. Rith', 82),
('WH002', 'Library Store', 'Building B, 1st Floor', 'Ms. Sreyneang', 64),
('WH003', 'Science Lab Store', 'Building C, Lab Wing', 'Mr. Piseth', 41),
('WH004', 'IT Equipment Room', 'Building A, 2nd Floor', 'Ms. Kunthea', 70),
('WH005', 'Cleaning Supply Room', 'Building D, Rear', 'Mr. Makara', 55)
ON CONFLICT (id) DO NOTHING;

-- 4. Suppliers
INSERT INTO public.suppliers (id, company, contact, phone, email, address) VALUES
('SUP01', 'Phnom Penh Stationery Co.', 'Mr. Sokha', '+855 12 345 678', 'sales@ppstationery.com', 'St. 271, Phnom Penh'),
('SUP02', 'Cambodia IT Solutions', 'Ms. Dara', '+855 98 765 432', 'info@camit.com', 'Monivong Blvd, Phnom Penh'),
('SUP03', 'Angkor Furniture Works', 'Mr. Vibol', '+855 11 222 333', 'angkor.furn@mail.com', 'Siem Reap'),
('SUP04', 'Mekong Lab Supplies', 'Dr. Chanthy', '+855 12 888 999', 'orders@mekonglab.com', 'Battambang'),
('SUP05', 'CleanPro Distribution', 'Ms. Srey', '+855 10 555 666', 'cleanpro@mail.com', 'Phnom Penh')
ON CONFLICT (id) DO NOTHING;

-- 5. Departments
INSERT INTO public.departments (id, name, head) VALUES
('D1', 'Primary Department', 'Ms. Bopha'),
('D2', 'Secondary Department', 'Mr. Vichea'),
('D3', 'Kindergarten', 'Ms. Socheata'),
('D4', 'Administration', 'Mr. Sokhom'),
('D5', 'IT Department', 'Mr. Thim Sin'),
('D6', 'Science Department', 'Dr. Chanthy')
ON CONFLICT (id) DO NOTHING;

