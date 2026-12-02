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
