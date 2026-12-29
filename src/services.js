export const serviceCatalog = [
  { id: 'laundry', name: 'Laundry by kg', description: 'Wash and fold, wash and steam iron, and woollen wash by weight.' },
  { id: 'dry-cleaning', name: 'Dry cleaning', description: 'Care for suits, sarees, dresses, coats, and occasion wear.' },
  { id: 'ironing', name: 'Steam ironing', description: 'A crisp finish for shirts, trousers, sarees, and other garments.' },
  { id: 'footwear', name: 'Shoe laundry', description: 'Cleaning for sneakers and other footwear.' },
  { id: 'furnishings', name: 'Upholstery and home furnishings', description: 'Cleaning for sofas, carpets, car seats, curtains, and bedding.' },
  { id: 'express', name: 'Express laundry', description: 'Ask your shop about express turnaround when you need laundry sooner.' },
  { id: 'extras', name: 'Add-ons and monthly packages', description: 'Ask your shop about fabric-care add-ons and monthly wash and steam iron packages.' },
]

export const services = serviceCatalog.map(({ name }) => name)

export const serviceCategories = [
  { id: 'all', label: 'All Services' },
  { id: 'laundry', label: 'Laundry by Kg' },
  { id: 'gents-dry-clean', label: "Dry Cleaning (Gent's)" },
  { id: 'ladies-dry-clean', label: 'Dry Cleaning (Ladies)' },
  { id: 'home-furnishing', label: 'Home Furnishing' },
  { id: 'steam-iron', label: 'Steam Iron' },
  { id: 'addons-packages', label: 'Add-ons & Packages' },
]

export const serviceItems = [
  // Laundry by Kg
  { id: 'laundry-wash-fold', category: 'laundry', name: 'Wash & Fold', price: 60, priceLabel: '₹60', unit: 'Kg', imageKey: 'wash-fold', image: '/services/wash-fold.jpg' },
  { id: 'laundry-wash-steam-iron', category: 'laundry', name: 'Wash & Steam Iron', price: 80, priceLabel: '₹80', unit: 'Kg', imageKey: 'wash-steam-iron', image: '/services/wash-steam-iron.jpg' },
  { id: 'laundry-woolen-wash', category: 'laundry', name: 'Woolen Wash', price: 100, priceLabel: '₹100', unit: 'Kg', imageKey: 'woolen-wash', image: '/services/woolen-wash.jpg' },
  { id: 'laundry-express-wash', category: 'laundry', name: 'Express Wash', price: 150, priceLabel: '₹150', unit: 'Kg', imageKey: 'express-wash', image: '/services/wash-fold.jpg' },

  // Add-ons
  { id: 'addon-fabric-softener', category: 'addons-packages', name: 'Fabric Softener', price: 50, priceLabel: '₹50', unit: 'cup', note: 'Add-on', imageKey: 'fabric-softener', image: '/services/laundry-addons.jpg' },
  { id: 'addon-antiseptic', category: 'addons-packages', name: 'Antiseptic Wash', price: 10, priceLabel: '₹10', unit: 'Kg', note: 'Add-on', imageKey: 'antiseptic', image: '/services/laundry-addons.jpg' },
  { id: 'addon-pods', category: 'addons-packages', name: 'Laundry Pods', price: 40, priceLabel: '₹40', unit: 'pod', note: 'Add-on', imageKey: 'pods', image: '/services/laundry-addons.jpg' },
  { id: 'addon-hanger-packing', category: 'addons-packages', name: 'Hanger Packing', price: 50, priceLabel: '₹50', unit: 'order', note: 'Add-on', imageKey: 'hanger-packing', image: '/services/coat-blazer.jpg' },
  { id: 'addon-starch', category: 'addons-packages', name: 'Starch', price: 50, priceLabel: '₹50+', unit: 'order', note: 'Starts from ₹50', imageKey: 'starch', image: '/services/laundry-addons.jpg' },

  // Monthly Packages
  { id: 'pkg-10kg', category: 'addons-packages', name: '10 Kg Wash & Steam Iron', price: 700, priceLabel: '₹700', unit: 'month', note: 'Monthly Package', imageKey: 'monthly-package-10kg', image: '/services/wash-steam-iron.jpg' },
  { id: 'pkg-20kg', category: 'addons-packages', name: '20 Kg Wash & Steam Iron', price: 1300, priceLabel: '₹1,300', unit: 'month', note: 'Monthly Package', imageKey: 'monthly-package-20kg', image: '/services/wash-steam-iron.jpg' },
  { id: 'pkg-50kg', category: 'addons-packages', name: '50 Kg Wash & Steam Iron', price: 3000, priceLabel: '₹3,000', unit: 'month', note: 'Monthly Package', imageKey: 'monthly-package-50kg', image: '/services/wash-steam-iron.jpg' },

  // Dry Cleaning - Gent's
  { id: 'gents-coat-blazer', category: 'gents-dry-clean', name: 'Coat / Blazer', price: 220, priceLabel: '₹220', unit: 'piece', imageKey: 'coat-blazer', image: '/services/coat-blazer.jpg' },
  { id: 'gents-suit-2pc', category: 'gents-dry-clean', name: 'Suit (2 pcs)', price: 300, priceLabel: '₹300', unit: 'set', imageKey: 'suit-2pc', image: '/services/coat-blazer.jpg' },
  { id: 'gents-suit-3pc', category: 'gents-dry-clean', name: 'Suit (3 pcs)', price: 400, priceLabel: '₹400', unit: 'set', imageKey: 'suit-3pc', image: '/services/coat-blazer.jpg' },
  { id: 'gents-waist-coat', category: 'gents-dry-clean', name: 'Waist Coat', price: 150, priceLabel: '₹150', unit: 'piece', imageKey: 'waist-coat', image: '/services/coat-blazer.jpg' },
  { id: 'gents-over-coat', category: 'gents-dry-clean', name: 'Over Coat', price: 350, priceLabel: '₹350', unit: 'piece', imageKey: 'over-coat', image: '/services/coat-blazer.jpg' },
  { id: 'gents-sweater-half', category: 'gents-dry-clean', name: 'Sweater (Half)', price: 120, priceLabel: '₹120', unit: 'piece', imageKey: 'sweater', image: '/services/woolen-wash.jpg' },
  { id: 'gents-sweater-full', category: 'gents-dry-clean', name: 'Sweater (Full)', price: 180, priceLabel: '₹180', unit: 'piece', imageKey: 'sweater', image: '/services/woolen-wash.jpg' },
  { id: 'gents-safari-suit', category: 'gents-dry-clean', name: 'Safari Suit', price: 250, priceLabel: '₹250', unit: 'set', imageKey: 'safari-suit', image: '/services/coat-blazer.jpg' },
  { id: 'gents-shirt', category: 'gents-dry-clean', name: 'Shirt', price: 100, priceLabel: '₹100', unit: 'piece', imageKey: 'shirt', image: '/services/wash-steam-iron.jpg' },
  { id: 'gents-tshirt', category: 'gents-dry-clean', name: 'T-Shirt', price: 80, priceLabel: '₹80', unit: 'piece', imageKey: 'tshirt', image: '/services/wash-fold.jpg' },
  { id: 'gents-jeans-pant', category: 'gents-dry-clean', name: 'Jeans / Pant', price: 100, priceLabel: '₹100', unit: 'piece', imageKey: 'jeans-pant', image: '/services/jeans-pant.jpg' },
  { id: 'gents-kurta-pajama', category: 'gents-dry-clean', name: 'Kurta Pajama', price: 180, priceLabel: '₹180', unit: 'set', imageKey: 'kurta-pajama', image: '/services/kurta-pajama.jpg' },
  { id: 'gents-jacket-half', category: 'gents-dry-clean', name: 'Jacket (Half)', price: 150, priceLabel: '₹150', unit: 'piece', imageKey: 'jacket', image: '/services/jacket.jpg' },
  { id: 'gents-jacket-normal', category: 'gents-dry-clean', name: 'Jacket (Normal)', price: 200, priceLabel: '₹200', unit: 'piece', imageKey: 'jacket', image: '/services/jacket.jpg' },
  { id: 'gents-jacket-leather', category: 'gents-dry-clean', name: 'Jacket (Leather)', price: 350, priceLabel: '₹350', unit: 'piece', imageKey: 'jacket', image: '/services/jacket.jpg' },
  { id: 'gents-sherwani', category: 'gents-dry-clean', name: 'Sherwani', price: 400, priceLabel: '₹400+', unit: 'set', note: 'Starts from ₹400', imageKey: 'sherwani', image: '/services/kurta-pajama.jpg' },
  { id: 'gents-track-suit', category: 'gents-dry-clean', name: 'Track Suit', price: 200, priceLabel: '₹200', unit: 'set', imageKey: 'track-suit', image: '/services/jacket.jpg' },
  { id: 'gents-cap-hat', category: 'gents-dry-clean', name: 'Cap / Hat', price: 100, priceLabel: '₹100', unit: 'piece', imageKey: 'cap-hat', image: '/services/cap-hat.jpg' },
  { id: 'gents-socks', category: 'gents-dry-clean', name: 'Socks', price: 50, priceLabel: '₹50', unit: 'pair', imageKey: 'socks', image: '/services/socks-undergarment.jpg' },
  { id: 'gents-undergarment', category: 'gents-dry-clean', name: 'Under Garment', price: 50, priceLabel: '₹50', unit: 'piece', imageKey: 'undergarment', image: '/services/socks-undergarment.jpg' },
  { id: 'gents-shoe-laundry-normal', category: 'gents-dry-clean', name: 'Shoe Laundry (Normal)', price: 200, priceLabel: '₹200', unit: 'pair', imageKey: 'shoes', image: '/services/shoes.jpg' },
  { id: 'gents-shoe-laundry-heavy', category: 'gents-dry-clean', name: 'Shoe Laundry (Heavy)', price: 300, priceLabel: '₹300', unit: 'pair', imageKey: 'shoes', image: '/services/shoes.jpg' },

  // Dry Cleaning - Ladies
  { id: 'ladies-coat-blazer', category: 'ladies-dry-clean', name: 'Coat / Blazer (Ladies)', price: 220, priceLabel: '₹220', unit: 'piece', imageKey: 'ladies-coat-blazer', image: '/services/coat-blazer.jpg' },
  { id: 'ladies-over-coat', category: 'ladies-dry-clean', name: 'Over Coat (Ladies)', price: 350, priceLabel: '₹350', unit: 'piece', imageKey: 'ladies-over-coat', image: '/services/coat-blazer.jpg' },
  { id: 'ladies-salwar-2pc-normal', category: 'ladies-dry-clean', name: 'Salwar Kameez (2 pcs - Normal)', price: 180, priceLabel: '₹180', unit: 'set', imageKey: 'salwar-kameez', image: '/services/salwar-kameez.jpg' },
  { id: 'ladies-salwar-2pc-heavy', category: 'ladies-dry-clean', name: 'Salwar Kameez (2 pcs - Heavy)', price: 280, priceLabel: '₹280', unit: 'set', imageKey: 'salwar-kameez', image: '/services/salwar-kameez.jpg' },
  { id: 'ladies-salwar-3pc-normal', category: 'ladies-dry-clean', name: 'Salwar Kameez (3 pcs - Normal)', price: 250, priceLabel: '₹250', unit: 'set', imageKey: 'salwar-kameez-3pc', image: '/services/salwar-kameez.jpg' },
  { id: 'ladies-salwar-3pc-heavy', category: 'ladies-dry-clean', name: 'Salwar Kameez (3 pcs - Heavy)', price: 350, priceLabel: '₹350', unit: 'set', imageKey: 'salwar-kameez-3pc', image: '/services/salwar-kameez.jpg' },
  { id: 'ladies-saree-normal', category: 'ladies-dry-clean', name: 'Saree (Normal)', price: 200, priceLabel: '₹200', unit: 'piece', imageKey: 'saree', image: '/services/saree.jpg' },
  { id: 'ladies-saree-heavy', category: 'ladies-dry-clean', name: 'Saree (Heavy)', price: 300, priceLabel: '₹300', unit: 'piece', imageKey: 'saree', image: '/services/saree.jpg' },
  { id: 'ladies-saree-silk', category: 'ladies-dry-clean', name: 'Saree (Silk)', price: 350, priceLabel: '₹350', unit: 'piece', imageKey: 'saree', image: '/services/saree.jpg' },
  { id: 'ladies-sweater-cardigan', category: 'ladies-dry-clean', name: 'Sweater / Cardigan', price: 180, priceLabel: '₹180', unit: 'piece', imageKey: 'cardigan', image: '/services/woolen-wash.jpg' },
  { id: 'ladies-blouse', category: 'ladies-dry-clean', name: 'Blouse', price: 60, priceLabel: '₹60+', unit: 'piece', note: 'Starts from ₹60', imageKey: 'blouse', image: '/services/salwar-kameez.jpg' },
  { id: 'ladies-shawl', category: 'ladies-dry-clean', name: 'Shawl', price: 150, priceLabel: '₹150', unit: 'piece', imageKey: 'shawl', image: '/services/saree.jpg' },
  { id: 'ladies-gown-dress', category: 'ladies-dry-clean', name: 'Gown / Dress', price: 250, priceLabel: '₹250 – ₹1,000', unit: 'piece', note: 'Starts from ₹250', imageKey: 'gown-dress', image: '/services/gown-dress.jpg' },
  { id: 'ladies-lehenga', category: 'ladies-dry-clean', name: 'Lehenga (3 pcs)', price: 400, priceLabel: '₹400 – ₹1,500', unit: 'set', note: 'Starts from ₹400', imageKey: 'lehenga', image: '/services/saree.jpg' },
  { id: 'ladies-jacket-half', category: 'ladies-dry-clean', name: 'Jacket (Ladies - Half)', price: 150, priceLabel: '₹150', unit: 'piece', imageKey: 'ladies-jacket', image: '/services/jacket.jpg' },
  { id: 'ladies-jacket-normal', category: 'ladies-dry-clean', name: 'Jacket (Ladies - Normal)', price: 200, priceLabel: '₹200', unit: 'piece', imageKey: 'ladies-jacket', image: '/services/jacket.jpg' },
  { id: 'ladies-jacket-leather', category: 'ladies-dry-clean', name: 'Jacket (Ladies - Leather)', price: 350, priceLabel: '₹350', unit: 'piece', imageKey: 'ladies-jacket', image: '/services/jacket.jpg' },
  { id: 'ladies-jump-suit', category: 'ladies-dry-clean', name: 'Jump Suit', price: 200, priceLabel: '₹200', unit: 'piece', imageKey: 'jumpsuit', image: '/services/jumpsuit.jpg' },
  { id: 'ladies-skirt', category: 'ladies-dry-clean', name: 'Skirt', price: 150, priceLabel: '₹150', unit: 'piece', imageKey: 'skirt', image: '/services/skirt.jpg' },
  { id: 'ladies-stole-scarf', category: 'ladies-dry-clean', name: 'Stole / Scarf', price: 100, priceLabel: '₹100', unit: 'piece', imageKey: 'stole-scarf', image: '/services/saree.jpg' },
  { id: 'ladies-dupatta-normal', category: 'ladies-dry-clean', name: 'Dupatta (Normal)', price: 60, priceLabel: '₹60', unit: 'piece', imageKey: 'dupatta', image: '/services/salwar-kameez.jpg' },
  { id: 'ladies-dupatta-heavy', category: 'ladies-dry-clean', name: 'Dupatta (Heavy)', price: 100, priceLabel: '₹100', unit: 'piece', imageKey: 'dupatta', image: '/services/salwar-kameez.jpg' },
  { id: 'ladies-shoe-laundry-normal', category: 'ladies-dry-clean', name: 'Shoe Laundry (Ladies - Normal)', price: 200, priceLabel: '₹200', unit: 'pair', imageKey: 'ladies-shoes', image: '/services/shoes.jpg' },
  { id: 'ladies-shoe-laundry-heavy', category: 'ladies-dry-clean', name: 'Shoe Laundry (Ladies - Heavy)', price: 300, priceLabel: '₹300', unit: 'pair', imageKey: 'ladies-shoes', image: '/services/shoes.jpg' },

  // Home Furnishing
  { id: 'home-blanket-single', category: 'home-furnishing', name: 'Blanket (Single)', price: 250, priceLabel: '₹250', unit: 'piece', imageKey: 'blanket-single', image: '/services/blanket.jpg' },
  { id: 'home-blanket-double', category: 'home-furnishing', name: 'Blanket (Double)', price: 400, priceLabel: '₹400', unit: 'piece', imageKey: 'blanket-double', image: '/services/blanket.jpg' },
  { id: 'home-quilt-single', category: 'home-furnishing', name: 'Quilt (Single)', price: 300, priceLabel: '₹300', unit: 'piece', imageKey: 'quilt', image: '/services/quilt.jpg' },
  { id: 'home-quilt-double', category: 'home-furnishing', name: 'Quilt (Double)', price: 500, priceLabel: '₹500', unit: 'piece', imageKey: 'quilt', image: '/services/quilt.jpg' },
  { id: 'home-curtain', category: 'home-furnishing', name: 'Curtain', price: 120, priceLabel: '₹120+', unit: 'panel', note: 'Starts from ₹120/panel', imageKey: 'curtain', image: '/services/curtain.jpg' },
  { id: 'home-bedsheet-single', category: 'home-furnishing', name: 'Bedsheet (Single)', price: 60, priceLabel: '₹60', unit: 'piece', imageKey: 'bedsheet', image: '/services/bedsheet.jpg' },
  { id: 'home-bedsheet-double', category: 'home-furnishing', name: 'Bedsheet (Double)', price: 100, priceLabel: '₹100', unit: 'piece', imageKey: 'bedsheet', image: '/services/bedsheet.jpg' },
  { id: 'home-bath-towel', category: 'home-furnishing', name: 'Bath Towel', price: 60, priceLabel: '₹60', unit: 'piece', imageKey: 'bath-towel', image: '/services/bath-towel.jpg' },
  { id: 'home-sofa-cleaning', category: 'home-furnishing', name: 'Sofa Cleaning', price: 350, priceLabel: '₹350', unit: 'seat', imageKey: 'sofa-cleaning', image: '/services/sofa-cleaning.jpg' },
  { id: 'home-soft-toy', category: 'home-furnishing', name: 'Soft Toy', price: 150, priceLabel: '₹150+', unit: 'piece', note: 'Starts from ₹150', imageKey: 'soft-toy', image: '/services/soft-toy.jpg' },
  { id: 'home-luggage-bag', category: 'home-furnishing', name: 'Luggage Bag', price: 250, priceLabel: '₹250+', unit: 'piece', note: 'Starts from ₹250', imageKey: 'luggage-bag', image: '/services/luggage-bag.jpg' },
  { id: 'home-carpet-cleaning', category: 'home-furnishing', name: 'Carpet Cleaning', price: 25, priceLabel: '₹25*', unit: 'sq.ft.', imageKey: 'carpet-cleaning', image: '/services/carpet-cleaning.jpg' },

  // Steam Iron
  { id: 'iron-tshirt', category: 'steam-iron', name: 'T-Shirt (Steam Iron)', price: 10, priceLabel: '₹10', unit: 'piece', imageKey: 'iron-tshirt', image: '/services/wash-steam-iron.jpg' },
  { id: 'iron-shirt', category: 'steam-iron', name: 'Shirt (Steam Iron)', price: 15, priceLabel: '₹15', unit: 'piece', imageKey: 'iron-shirt', image: '/services/wash-steam-iron.jpg' },
  { id: 'iron-jeans-pant', category: 'steam-iron', name: 'Jeans / Pant (Steam Iron)', price: 15, priceLabel: '₹15', unit: 'piece', imageKey: 'iron-jeans-pant', image: '/services/jeans-pant.jpg' },
  { id: 'iron-coat-blazer', category: 'steam-iron', name: 'Coat / Blazer (Steam Iron)', price: 80, priceLabel: '₹80', unit: 'piece', imageKey: 'iron-coat-blazer', image: '/services/coat-blazer.jpg' },
  { id: 'iron-saree', category: 'steam-iron', name: 'Saree (Steam Iron)', price: 80, priceLabel: '₹80', unit: 'piece', imageKey: 'iron-saree', image: '/services/saree.jpg' },
  { id: 'iron-salwar-kameez', category: 'steam-iron', name: 'Salwar Kameez (Steam Iron)', price: 40, priceLabel: '₹40', unit: 'set', imageKey: 'iron-salwar-kameez', image: '/services/salwar-kameez.jpg' },
  { id: 'iron-gown-dress', category: 'steam-iron', name: 'Gown / Dress (Steam Iron)', price: 100, priceLabel: '₹100+', unit: 'piece', note: 'Starts from ₹100', imageKey: 'iron-gown-dress', image: '/services/gown-dress.jpg' },
  { id: 'iron-curtain', category: 'steam-iron', name: 'Curtain (Steam Iron)', price: 40, priceLabel: '₹40+', unit: 'panel', note: 'Starts from ₹40', imageKey: 'iron-curtain', image: '/services/curtain.jpg' },
  { id: 'iron-bedsheet-single', category: 'steam-iron', name: 'Bedsheet (Steam Iron - Single)', price: 20, priceLabel: '₹20', unit: 'piece', imageKey: 'iron-bedsheet', image: '/services/bedsheet.jpg' },
  { id: 'iron-bedsheet-double', category: 'steam-iron', name: 'Bedsheet (Steam Iron - Double)', price: 30, priceLabel: '₹30', unit: 'piece', imageKey: 'iron-bedsheet', image: '/services/bedsheet.jpg' },
]

export const monthlyPackagePlans = [
  { id: 'pkg-10kg', name: '10 Kg Wash & Steam Iron', kg: 10, priceRupees: 700, pricePaise: 70000, defaultDays: 30 },
  { id: 'pkg-20kg', name: '20 Kg Wash & Steam Iron', kg: 20, priceRupees: 1300, pricePaise: 130000, defaultDays: 30 },
  { id: 'pkg-50kg', name: '50 Kg Wash & Steam Iron', kg: 50, priceRupees: 3000, pricePaise: 300000, defaultDays: 30 },
]
