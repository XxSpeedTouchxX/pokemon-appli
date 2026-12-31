-- 070 (2026-12-31, porteur) : 5 boosters Règne Delta par mois en achat direct au PK shop (10 avant). Les autres stocks ne changent pas.
-- Les boosters déjà achetés ce mois-ci comptent. Relancer 018 remettrait 10 : relance alors 070.
-- Supabase Studio › SQL Editor › Run. Rejouable. Test : tests/test_070.sql.
update public.shop_stock set qty = 5 where item = 'achat-booster';
