/**
 * The three tour videos. `say` is the voiceover, `img` the screens (several are shown in turn),
 * `scroll` pans a full-page capture, `pro` labels features the app marks as Pro.
 */
const end = { end: true, title: ['WhereDidIt', 'Go'], say: 'Where Did It Go. Join the test, and tell us what you think.' }

export default [
  {
    slug: '1-track', kicker: 'Part 1 · Track', scenes: [
      { intro: true, title: ['Every expense.', 'In seconds.'], say: 'Here is how you track every expense with Where Did It Go.' },
      { img: ['home'], scroll: true, title: ['It all starts', 'at home.'], sub: 'Balance, wallets and recent spending', say: 'Your balance, your wallets, and where the money went. All on one screen.' },
      { typing: true, title: ['Type it.', 'It adds up.'], sub: '4.50+12.90 becomes $17.40', say: 'Add an expense in seconds, and do the math right in the amount box.' },
      { img: ['split'], title: ['One receipt,', 'split.'], sub: 'Several categories, one payment', say: 'Bought different things at once? Split one payment across categories.' },
      { img: ['receipt'], title: ['Scan the', 'receipt.'], sub: 'Take a photo or upload one', say: 'You can also scan a receipt with your camera.' },
      { img: ['sms'], title: ['Paste a bank', 'message.'], sub: 'Read on your device', say: 'Or paste a bank message, and the app reads it right on your phone.' },
      { img: ['income', 'transfer'], title: ['Income and', 'transfers.'], sub: 'Every movement, recorded', say: 'Record income, or move money between your wallets.' },
      { img: ['activity'], scroll: true, title: ['Find any', 'purchase.'], sub: 'Search, filter and an activity map', say: 'Search and filter your history, with a map of your active days.' },
      { img: ['categories'], scroll: true, title: ['Your own', 'categories.'], sub: 'Names, icons and colours', say: 'Shape the categories around your life.' },
      { img: ['accounts', 'accountform'], title: ['Every', 'wallet.'], sub: 'Cash, checking and more', say: 'And keep every wallet in one place.' },
      end,
    ],
  },
  {
    slug: '2-plan', kicker: 'Part 2 · Plan', scenes: [
      { intro: true, title: ['Plan it', 'before you spend it.'], say: 'Tracking is the start. Now plan your money.' },
      { img: ['budgets'], scroll: true, title: ['Budgets that', 'speak up.'], sub: 'Left or over, by category', say: 'Set a budget for each category, and see at once what is left, or what went over.' },
      { img: ['recurring'], title: ['Bills on', 'repeat.'], sub: 'Rent, internet, salary', say: 'Rent, internet and salary can post themselves every month.' },
      { img: ['goals'], title: ['Save for', 'what matters.'], sub: 'Goals with progress bars', say: 'Create savings goals, and watch each one fill up.' },
      { img: ['debts'], scroll: true, title: ['Who owes', 'whom?'], sub: 'Lent, borrowed and a payoff plan', say: 'Track what you lent and what you borrowed, with a plan to pay it off.' },
      { img: ['debtform'], title: ['Add it', 'in a moment.'], sub: 'Person, amount, due date', say: 'Just add the person, the amount, and a date.' },
      { img: ['insights'], scroll: true, title: ['See the', 'pattern.'], sub: 'Savings rate, cash flow, categories', say: 'Insights show your savings rate, daily spending, cash flow, and where most of it goes.' },
      end,
    ],
  },
  {
    slug: '3-private', kicker: 'Part 3 · Yours', scenes: [
      { intro: true, title: ['Your money.', 'Your rules.'], say: 'Your money is personal. The app treats it that way.' },
      { img: ['home'], title: ['No bank', 'login.'], sub: 'Works offline', say: 'There is no bank login, and it works offline.' },
      { img: ['home', 'blur'], pro: true, title: ['Hide the', 'numbers.'], sub: 'Blur amounts in public', say: 'With Pro, blur your amounts when someone is looking.' },
      { img: ['security'], title: ['Lock it', 'down.'], sub: 'PIN lock and privacy options', say: 'Lock the app with a PIN.' },
      { img: ['backups'], pro: true, title: ['Take your', 'data with you.'], sub: 'Backups, encrypted export, CSV', say: 'Back up and export your data, including an encrypted copy.' },
      { img: ['home', 'light', 'oled'], title: ['Dark, light', 'or black.'], sub: 'Pick your look', say: 'Choose dark, light, or true black.' },
      { img: ['home', 'ru', 'tj'], title: ['Three', 'languages.'], sub: 'English · Русский · Тоҷикӣ', say: 'Use it in English, Russian, or Tajik.' },
      { img: ['settings'], scroll: true, title: ['Set it', 'your way.'], sub: 'Currency, format, navigation', say: 'And set your currency, format, and tabs the way you like.' },
      end,
    ],
  },
]
