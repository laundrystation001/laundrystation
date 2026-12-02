import { useState } from 'react'
import { shops } from './shops'
import WalkInOrder from './WalkInOrder'

const shopPreferenceKey = 'laundry-station.selected-shop'

function readShopPreference() {
  try {
    return localStorage.getItem(shopPreferenceKey)
  } catch {
    return null
  }
}

export default function Dashboard() {
  const [shopId, setShopId] = useState(readShopPreference)
  const [preferenceUnavailable, setPreferenceUnavailable] = useState(false)
  const selectedShop = shops.find((shop) => shop.id === shopId)

  function selectShop(id) {
    setShopId(id)
    try {
      localStorage.setItem(shopPreferenceKey, id)
      setPreferenceUnavailable(false)
    } catch {
      setPreferenceUnavailable(true)
    }
  }

  return (
    <main className="wrap section dashboard">
      <a href="/" className="wordmark">Laundry Station</a>
      <h1>Counter dashboard</h1>
      <p>Development preview. Use sample records only.</p>
      <WalkInOrder shop={selectedShop}>
        <fieldset>
          <legend>Choose the shop receiving the order</legend>
          <div className="shop-grid">
            {shops.map((shop) => (
              <label className="shop-option" key={shop.id}>
                <input
                  type="radio"
                  required
                  name="shop"
                  value={shop.id}
                  checked={shop.id === shopId}
                  onChange={() => selectShop(shop.id)}
                />
                {shop.name}
              </label>
            ))}
          </div>
        </fieldset>
        <p role="status">
          {selectedShop ? `Selected shop: ${selectedShop.name}` : 'Select a shop to begin.'}
          {preferenceUnavailable && ' This browser could not remember your selection.'}
        </p>
      </WalkInOrder>
    </main>
  )
}
