-- Row ids are made on the device, so the same ids can reach a second account: one phone
-- signing into another account, or a backup restored there. With `id` alone as the key, the
-- first account's rows blocked the second account's upload. Key each row by owner and id.
alter table public.accounts drop constraint accounts_pkey, add primary key (user_id, id);
alter table public.categories drop constraint categories_pkey, add primary key (user_id, id);
alter table public.budgets drop constraint budgets_pkey, add primary key (user_id, id);
alter table public.goals drop constraint goals_pkey, add primary key (user_id, id);
alter table public.transactions drop constraint transactions_pkey, add primary key (user_id, id);
alter table public.recurring drop constraint recurring_pkey, add primary key (user_id, id);
alter table public.debts drop constraint debts_pkey, add primary key (user_id, id);
