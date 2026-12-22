export async function seedDemo(page) {
// Demo ledger: round, believable numbers. Amounts are in cents.
await page.evaluate(async () => {
  const db = await new Promise((res) => {
    const r = indexedDB.open('wherediditgo')
    r.onsuccess = () => res(r.result)
  })
  const all = (s) => new Promise((res) => {
    db.transaction(s).objectStore(s).getAll().onsuccess = (e) => res(e.target.result)
  })
  const put = (s, rows) => new Promise((res) => {
    const tx = db.transaction(s, 'readwrite')
    rows.forEach((r) => tx.objectStore(s).put(r))
    tx.oncomplete = res
  })
  const accounts = await all('accounts')
  const cats = await all('categories')
  const cat = (name) => cats.find((c) => c.name === name)
  const checking = accounts.find((a) => a.type === 'checking')
  const cash = accounts.find((a) => a.type === 'cash')
  const pad = (n) => String(n).padStart(2, '0')
  const now = new Date()
  const day = (back) => {
    const d = new Date(now)
    d.setDate(d.getDate() - back)
    return d
  }
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

  const plan = [
    ['Food & Drink', 'Groceries', 4820, 3], ['Food & Drink', 'Coffee', 450, 2],
    ['Transport', 'Fuel', 3600, 9], ['Shopping', 'New sneakers', 7900, 13],
    ['Bills', 'Internet', 2500, 14], ['Entertainment', 'Cinema', 1800, 8],
    ['Health', 'Pharmacy', 2140, 11], ['Food & Drink', 'Lunch', 1350, 5],
  ]
  const txs = []
  let n = 0
  const add = (type, amount, categoryId, note, back, accountId = checking.id) => {
    const d = day(back)
    txs.push({ id: `tx_film_${n++}`, type, amount, accountId, categoryId, note, date: iso(d), createdAt: d.toISOString() })
  }
  for (let month = 0; month < 3; month++) {
    add('income', 320000, cat('Salary').id, 'Salary', month * 30 + 20)
    plan.forEach(([c, note, amount, every], i) => {
      for (let back = month * 30 + (i % every) + 1; back < (month + 1) * 30; back += every) {
        add('expense', amount + ((back * 37) % 400) + month * 260, cat(c).id, note, back, i === 1 ? cash.id : checking.id)
      }
    })
  }
  await put('transactions', txs)
  await put('accounts', [{ ...checking, balance: 384250 }, { ...cash, balance: 18600 }])
  const month = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`
  const budgets = [['Food & Drink', 40000], ['Transport', 15000], ['Shopping', 20000], ['Entertainment', 8000]]
  await put('budgets', budgets.map(([c, amount], i) => ({ id: `bud_${i}`, categoryId: cat(c).id, month, limitAmount: amount })))
  await put('goals', [
    ['Emergency fund', 500000, 340000, '#2a9d8f'], ['New laptop', 180000, 126000, '#9b5de5'], ['Summer trip', 120000, 45000, '#e07a5f'],
  ].map(([name, targetAmount, currentAmount, color], i) => ({
    id: `goal_${i}`, name, targetAmount, currentAmount, color, icon: 'piggy-bank', createdAt: now.toISOString(),
  })))
  const due = day(-18)
  await put('debts', [
    { id: 'debt_1', type: 'lent', personName: 'Alex', amount: 12000, paidAmount: 4000, note: 'Concert tickets', dueDate: iso(due) },
    { id: 'debt_2', type: 'borrowed', personName: 'Sam', amount: 7500, paidAmount: 2500, note: 'Dinner' },
  ].map((d) => ({ ...d, status: 'active', createdAt: now.toISOString(), updatedAt: now.toISOString() })))
  db.close()
})
}
