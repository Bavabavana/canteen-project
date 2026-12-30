-- Smart Canteen Pre-Order System — Seed Data (All 39 Exact Menu Items)
-- Safe to re-run: uses ON DUPLICATE KEY UPDATE so existing prices/stocks are preserved.

USE smart_canteen;

INSERT INTO menu_items (
  id, name, category, description, price, prep_minutes, is_veg, available, featured,
  total_stock, confirmed_stock, image_url, accent_tone, spice_level
) VALUES
-- 1. VEG ITEMS (11)
('veg-idly', 'Idly', 'VEG', 'Soft steamed rice cakes served hot with lentil sambar and coconut chutney.', 20.00, 4, 1, 1, 1, 50, 0, '/src/assets/images/dish_idli_vada_1798608164466.jpg', 'forest', 'Mild'),
('veg-dosa', 'Dosa', 'VEG', 'Thin crisp golden fermented crepe served with fresh chutney and sambar.', 30.00, 6, 1, 1, 0, 40, 0, '/src/assets/images/dish_masala_dosa_1798608164182.jpg', 'forest', 'Mild'),
('veg-masala-dosa', 'Masala Dosa', 'VEG', 'Golden dosa filled with spiced potato masala, roasted onions, and served with chutneys.', 50.00, 8, 1, 1, 1, 35, 0, '/src/assets/images/dish_masala_dosa_1798608164182.jpg', 'forest', 'Medium'),
('veg-pongal', 'Pongal', 'VEG', 'Creamy ghee ven pongal tempered with cashews, cumin, and black pepper.', 35.00, 5, 1, 1, 0, 30, 0, '/src/assets/images/dish_poori_pongal_1798613627492.jpg', 'forest', 'Mild'),
('veg-poori', 'Poori', 'VEG', 'Fluffy puffed golden wheat pooris paired with spiced potato masala.', 40.00, 7, 1, 1, 0, 30, 0, '/src/assets/images/dish_poori_pongal_1798613627492.jpg', 'forest', 'Medium'),
('veg-meals', 'Veg Meals', 'VEG', 'Complete South Indian banana-leaf thali with rice, sambar, rasam, kootu, poriyal, curd, and appalam.', 80.00, 8, 1, 1, 1, 40, 0, '/src/assets/images/dish_veg_meals_1798613623853.jpg', 'forest', 'Medium'),
('veg-fried-rice', 'Veg Fried Rice', 'VEG', 'Wok-tossed basmati rice with crisp carrots, beans, cabbage, and spring onions.', 60.00, 9, 1, 1, 0, 35, 0, '/src/assets/images/dish_veg_fried_rice_1798613624963.jpg', 'forest', 'Medium'),
('veg-noodles', 'Veg Noodles', 'VEG', 'Stir-fried canteen noodles tossed with fresh vegetables and mild soy-pepper glaze.', 60.00, 9, 1, 1, 0, 30, 0, NULL, 'forest', 'Medium'),
('veg-chapathi', 'Chapathi (2 Pieces)', 'VEG', 'Two soft whole-wheat tawa chapathis served with flavorful vegetable kurma.', 30.00, 6, 1, 1, 0, 45, 0, NULL, 'forest', 'Mild'),
('veg-parotta', 'Parotta (2 Pieces)', 'VEG', 'Two flaky layered Malabar parottas served hot with veg salna.', 40.00, 7, 1, 1, 0, 35, 0, NULL, 'forest', 'Medium'),
('veg-paneer-rice', 'Paneer Rice', 'VEG', 'Aromatic spiced rice loaded with seared paneer cubes, peppers, and herbs.', 70.00, 10, 1, 1, 0, 25, 0, '/src/assets/images/dish_veg_fried_rice_1798613624963.jpg', 'forest', 'Medium'),

-- 2. NON-VEG ITEMS (8)
('nonveg-chicken-biryani', 'Chicken Biryani', 'NON-VEG', 'Aromatic saffron dum biryani with tender spiced chicken, roasted cashews, and raita.', 120.00, 10, 0, 1, 1, 35, 0, '/src/assets/images/dish_hyderabadi_biryani_1798608165148.jpg', 'chili', 'Spicy'),
('nonveg-egg-biryani', 'Egg Biryani', 'NON-VEG', 'Fragrant spiced basmati biryani served with two masala-roasted eggs and raita.', 90.00, 8, 0, 1, 0, 30, 0, '/src/assets/images/dish_hyderabadi_biryani_1798608165148.jpg', 'chili', 'Medium'),
('nonveg-chicken-fried-rice', 'Chicken Fried Rice', 'NON-VEG', 'Smoky wok-tossed rice with juicy chicken strips, egg, and crisp spring onions.', 90.00, 10, 0, 1, 0, 30, 0, '/src/assets/images/dish_veg_fried_rice_1798613624963.jpg', 'chili', 'Medium'),
('nonveg-egg-fried-rice', 'Egg Fried Rice', 'NON-VEG', 'Classic fried rice tossed with scrambled egg, cracked pepper, and vegetables.', 70.00, 8, 0, 1, 0, 30, 0, NULL, 'chili', 'Medium'),
('nonveg-chicken-noodles', 'Chicken Noodles', 'NON-VEG', 'Hot stir-fried noodles with spiced shredded chicken, egg, and crunchy peppers.', 90.00, 10, 0, 1, 0, 25, 0, NULL, 'chili', 'Spicy'),
('nonveg-chicken-65', 'Chicken 65', 'NON-VEG', 'Crispy South Indian deep-fried spiced chicken tossed with curry leaves and lime.', 100.00, 9, 0, 1, 1, 25, 0, '/src/assets/images/dish_chicken_65_1798613625089.jpg', 'chili', 'Spicy'),
('nonveg-chicken-meals', 'Chicken Meals', 'NON-VEG', 'Full canteen non-veg meal with steamed rice, rich chicken gravy, rasam, and sides.', 130.00, 10, 0, 1, 0, 20, 0, NULL, 'chili', 'Spicy'),
('nonveg-egg-dosa', 'Egg Dosa', 'NON-VEG', 'Crispy dosa layered with seasoned beaten egg, onions, black pepper, and chutney.', 50.00, 7, 0, 1, 0, 30, 0, '/src/assets/images/dish_masala_dosa_1798608164182.jpg', 'chili', 'Medium'),

-- 3. SNACKS (10)
('snack-samosa', 'Samosa', 'SNACKS', 'Crispy flaky triangle pastry stuffed with spiced potatoes, peas, and chutney.', 15.00, 3, 1, 1, 1, 60, 0, '/src/assets/images/dish_samosa_chai_1798608165331.jpg', 'saffron', 'Medium'),
('snack-veg-puffs', 'Veg Puffs', 'SNACKS', 'Golden baked puff pastry filled with peppery onion-carrot masala.', 20.00, 2, 1, 1, 0, 40, 0, '/src/assets/images/dish_paneer_roll_1798608162811.jpg', 'saffron', 'Medium'),
('snack-egg-puffs', 'Egg Puffs', 'SNACKS', 'Flaky bakery puff pastry stuffed with spiced onion masala and boiled egg.', 25.00, 2, 0, 1, 0, 35, 0, NULL, 'saffron', 'Medium'),
('snack-sandwich', 'Sandwich', 'SNACKS', 'Toasted veggie sandwich with green chutney, crisp cucumber, tomato, and cheese.', 40.00, 5, 1, 1, 0, 25, 0, '/src/assets/images/dish_paneer_roll_1798608162811.jpg', 'saffron', 'Mild'),
('snack-burger', 'Burger', 'SNACKS', 'Sesame bun grilled veggie patty burger with lettuce, tomato, and melted cheese.', 60.00, 7, 1, 1, 1, 25, 0, '/src/assets/images/dish_burger_fries_1798613627073.jpg', 'saffron', 'Mild'),
('snack-french-fries', 'French Fries', 'SNACKS', 'Hot golden crispy potato fries dusted with sea salt and served with ketchup.', 50.00, 6, 1, 1, 0, 30, 0, '/src/assets/images/dish_burger_fries_1798613627073.jpg', 'saffron', 'Mild'),
('snack-cutlet', 'Cutlet', 'SNACKS', 'Crunchy crumb-coated vegetable cutlet served warm with tomato ketchup.', 20.00, 3, 1, 1, 0, 40, 0, NULL, 'saffron', 'Medium'),
('snack-bajji', 'Bajji', 'SNACKS', 'Crispy gram-flour dipped hot onion and chili fritters with coconut chutney.', 15.00, 4, 1, 1, 0, 50, 0, NULL, 'saffron', 'Medium'),
('snack-vada', 'Vada', 'SNACKS', 'Freshly fried crisp medu vada with pepper and curry leaves.', 10.00, 3, 1, 1, 0, 60, 0, '/src/assets/images/dish_idli_vada_1798608164466.jpg', 'saffron', 'Mild'),
('snack-cake', 'Cake', 'SNACKS', 'Soft bakery sponge cake slice — fresh daily chocolate or vanilla treat.', 30.00, 1, 1, 1, 0, 20, 0, NULL, 'amber', 'Mild'),

-- 4. BEVERAGES (10)
('bev-tea', 'Tea', 'BEVERAGES', 'Hot brewed Indian milk tea infused with cardamom and crushed ginger.', 10.00, 2, 1, 1, 0, 80, 0, '/src/assets/images/dish_samosa_chai_1798608165331.jpg', 'espresso', 'Mild'),
('bev-coffee', 'Coffee', 'BEVERAGES', 'Steaming South Indian filter coffee frothed smooth with hot milk.', 15.00, 2, 1, 1, 1, 70, 0, NULL, 'espresso', 'Mild'),
('bev-milk', 'Milk', 'BEVERAGES', 'Warm sweetened fresh milk lightly flavored with cardamom.', 15.00, 2, 1, 1, 0, 40, 0, NULL, 'espresso', 'Mild'),
('bev-badam-milk', 'Badam Milk', 'BEVERAGES', 'Rich saffron-almond milk served warm or chilled with crushed nuts.', 25.00, 2, 1, 1, 0, 35, 0, NULL, 'amber', 'Mild'),
('bev-fresh-juice', 'Fresh Juice', 'BEVERAGES', 'Seasonal pressed fruit juice served chilled with no artificial flavors.', 40.00, 4, 1, 1, 0, 30, 0, NULL, 'saffron', 'Mild'),
('bev-lemon-juice', 'Lemon Juice', 'BEVERAGES', 'Refreshing lime juice with a light twist of mint and chilled water.', 20.00, 2, 1, 1, 0, 45, 0, NULL, 'forest', 'Mild'),
('bev-rose-milk', 'Rose Milk', 'BEVERAGES', 'Chilled pastel pink rose-infused milk topped with crushed pistachios.', 25.00, 2, 1, 1, 0, 35, 0, '/src/assets/images/dish_cold_drinks_1798613627189.jpg', 'espresso', 'Mild'),
('bev-cold-coffee', 'Cold Coffee', 'BEVERAGES', 'Frothy iced coffee blended creamy with milk and dark cocoa drizzle.', 40.00, 3, 1, 1, 1, 30, 0, '/src/assets/images/dish_cold_drinks_1798613627189.jpg', 'espresso', 'Mild'),
('bev-milkshake', 'Milkshake', 'BEVERAGES', 'Thick creamy blended milkshake — rich chocolate, mango, or strawberry.', 50.00, 4, 1, 1, 0, 25, 0, '/src/assets/images/dish_cold_drinks_1798613627189.jpg', 'espresso', 'Mild'),
('bev-water-bottle', 'Water Bottle', 'BEVERAGES', 'Chilled sealed 1-litre packaged drinking water bottle.', 20.00, 1, 1, 1, 0, 100, 0, NULL, 'forest', 'Mild')
ON DUPLICATE KEY UPDATE id = id;
