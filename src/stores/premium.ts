import { defineStore } from 'pinia'
import { ref } from 'vue'
import {
  PremiumManager,
  PRO_PRODUCT,
  type ProductDetails,
  type PurchaseOptions,
  type SubscriptionPlanId,
} from '@/services/native/billing'
import { hasActiveRewardedPass, showRewardedAd, getRewardedPassHoursRemaining } from '@/services/native/ads'
import { useAccountsStore } from '@/stores/accounts'
import { useCategoriesStore } from '@/stores/categories'
import { useTransactionsStore } from '@/stores/transactions'
import { monthKey, isInMonth } from '@/lib/dates'
import { PRO_IS_FREE } from '@/lib/pricing'

export { PRO_IS_FREE }

export const MAX_FREE_ACCOUNTS = 2
export const MAX_FREE_MONTHLY_TXS = 100
export const MAX_FREE_CATEGORIES = 15

export const usePremiumStore = defineStore('premium', () => {
  const isPremiumUser = ref(PRO_IS_FREE)
  const isRewardedPassActive = ref(false)
  const paywallOpen = ref(false)
  const paywallReason = ref<string>('')
  const loading = ref(false)
  const productDetails = ref<ProductDetails>(PRO_PRODUCT)
  const pendingAction = ref<(() => Promise<void> | void) | null>(null)

  async function executePendingAction() {
    if (pendingAction.value) {
      const action = pendingAction.value
      pendingAction.value = null
      try {
        await action()
      } catch (err) {
        console.error('Failed to execute pending action after unlock:', err)
      }
    }
  }

  async function load(force = false) {
    if (PRO_IS_FREE) return
    const isPurchased = await PremiumManager.checkStatus(force)
    isRewardedPassActive.value = hasActiveRewardedPass()
    isPremiumUser.value = isPurchased || isRewardedPassActive.value
  }

  function openPaywall(reason = '', onUnlock?: () => Promise<void> | void) {
    paywallReason.value = reason
    pendingAction.value = onUnlock || null
    paywallOpen.value = true
  }

  function closePaywall(clearPending = true) {
    paywallOpen.value = false
    paywallReason.value = ''
    if (clearPending) {
      pendingAction.value = null
    }
  }

  async function buyPro(
    plan: SubscriptionPlanId = 'lifetime',
    options?: PurchaseOptions,
  ): Promise<{ success: boolean; cancelled: boolean; error?: any }> {
    loading.value = true
    try {
      const res = await PremiumManager.purchasePlan(plan, options)
      if (res.success) {
        isPremiumUser.value = true
        await executePendingAction()
        closePaywall(false)
      }
      return res
    } finally {
      loading.value = false
    }
  }

  async function presentNativePaywall(): Promise<{ success: boolean; error?: any }> {
    loading.value = true
    try {
      const res = await PremiumManager.presentPaywallWithDetails()
      if (res.success) {
        isPremiumUser.value = true
        await executePendingAction()
        closePaywall(false)
      }
      return res
    } finally {
      loading.value = false
    }
  }

  async function openCustomerCenter(): Promise<void> {
    await PremiumManager.presentCustomerCenter()
    await load()
  }

  async function restore(): Promise<boolean> {
    loading.value = true
    try {
      const restored = await PremiumManager.restorePurchases()
      if (restored) {
        isPremiumUser.value = true
        await executePendingAction()
        closePaywall(false)
      }
      return restored
    } finally {
      loading.value = false
    }
  }

  async function watchAdForPro(): Promise<boolean> {
    loading.value = true
    try {
      const earned = await showRewardedAd()
      if (earned) {
        isRewardedPassActive.value = true
        isPremiumUser.value = true
        await executePendingAction()
        closePaywall(false)
      }
      return earned
    } finally {
      loading.value = false
    }
  }

  async function resetProStatus(): Promise<void> {
    await PremiumManager.resetPremium()
    try {
      localStorage.removeItem('wdg_rewarded_pass_expires')
    } catch {}
    isRewardedPassActive.value = false
    isPremiumUser.value = false
  }

  async function recheckStatus(): Promise<boolean> {
    loading.value = true
    try {
      await PremiumManager.resetPremium()
      const isPurchased = await PremiumManager.checkStatus()
      isRewardedPassActive.value = hasActiveRewardedPass()
      isPremiumUser.value = isPurchased || isRewardedPassActive.value
      return isPremiumUser.value
    } finally {
      loading.value = false
    }
  }

  function canAddAccount(): boolean {
    if (isPremiumUser.value) return true
    const accounts = useAccountsStore()
    return accounts.accounts.length < MAX_FREE_ACCOUNTS
  }

  function canAddCategory(): boolean {
    if (isPremiumUser.value) return true
    const categories = useCategoriesStore()
    return categories.categories.length < MAX_FREE_CATEGORIES
  }

  function canAddTransaction(): boolean {
    if (isPremiumUser.value) return true
    const txStore = useTransactionsStore()
    const currentKey = monthKey()
    const countThisMonth = txStore.transactions.filter((t) => isInMonth(t.date, currentKey)).length
    return countThisMonth < MAX_FREE_MONTHLY_TXS
  }

  return {
    isPremiumUser,
    paywallOpen,
    paywallReason,
    loading,
    productDetails,
    load,
    openPaywall,
    closePaywall,
    buyPro,
    presentNativePaywall,
    openCustomerCenter,
    restore,
    watchAdForPro,
    resetProStatus,
    recheckStatus,
    isRewardedPassActive,
    getRewardedPassHoursRemaining,
    canAddAccount,
    canAddCategory,
    canAddTransaction,
    pendingAction,
    executePendingAction,
  }
})
