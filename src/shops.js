export const shops = [
  {
    id: 'mussoorie-road',
    name: 'Mussoorie Road',
    address:
      'C32H+PWP, Mussoorie Rd, near DIT University, Salan Gaon, Bhagwant Pur, Dehradun, Kirsali Gaon, Uttarakhand 248009',
  },
  {
    id: 'canal-road',
    name: 'Canal Road',
    address: 'Canal Rd, Kishanpur, Dehradun, Uttarakhand 248009',
  },
]

export function shopName(id) {
  return shops.find((shop) => shop.id === id)?.name ?? 'Unknown shop'
}
