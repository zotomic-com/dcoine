"use client";

export type Role = "user" | "admin";
export type TokenSymbol = "DC" | "USDT" | "ETH" | "BTC";

export interface User {
  id: string;
  email: string;
  role: Role;
  password?: string;
  referralCode: string;
  referredBy?: string;
  walletAddress?: string;
  balance: number; // DC balance
  streakDays: number;
}

export interface TokenBalance {
  symbol: TokenSymbol;
  name: string;
  balance: number;
  usdPrice: number;
  change24h: number;
}

export interface MiningState {
  running: boolean;
  startTime: number | null;
  baseRatePerHour: number;
  currentMultiplier: number;
  lastClaimedAt: number | null;
  totalSessionEarned: number;
  dailyStreak: number;
}

export interface NewsSource {
  id: string;
  name: string;
  url: string;
  type: "rss" | "json_api";
  active: boolean;
  articleCount?: number;
}

export interface NewsArticle {
  id: string;
  title: string;
  link: string;
  source: string;
  category: string;
  published: string;
  snippet?: string;
}

export interface Transaction {
  id: string;
  type: "mining_reward" | "referral_bonus" | "airdrop" | "claim" | "swap" | "p2p_escrow" | "transfer";
  amount: number;
  symbol?: string;
  hash: string;
  timestamp: number;
  status: "confirmed" | "pending";
}

export interface P2POffer {
  id: string;
  merchantName: string;
  type: "buy" | "sell";
  pricePerDC: number;
  fiatCurrency: string;
  minLimit: number;
  maxLimit: number;
  paymentMethods: string[];
  completionRate: number;
  totalOrders: number;
}

export interface P2POrder {
  id: string;
  offerId: string;
  type: "buy" | "sell";
  merchantName: string;
  dcAmount: number;
  fiatAmount: number;
  fiatCurrency: string;
  pricePerDC: number;
  paymentMethod: string;
  status: "escrow_locked" | "paid" | "completed" | "cancelled";
  timestamp: number;
}

export interface NonCustodialWallet {
  address: string;
  seedPhrase: string[];
  isBackedUp: boolean;
}

const DEFAULT_USERS: User[] = [
  {
    id: "admin-1",
    email: "dcoiner.com@gmail.com",
    password: "Admin@dcoiner.com",
    role: "admin",
    referralCode: "DCOIN-ADMIN",
    balance: 14800.5,
    streakDays: 42,
  },
  {
    id: "user-1",
    email: "user@dcoine.app",
    role: "user",
    referralCode: "DC-ALPHA-77",
    referredBy: "DCOIN-ADMIN",
    walletAddress: "0x71C8A9b2931F4F9e2b96e5D099C1284E9F",
    balance: 2503.9,
    streakDays: 14,
  },
];

const DEFAULT_TOKENS: TokenBalance[] = [
  { symbol: "DC", name: "D Coin", balance: 2503.9, usdPrice: 0.1245, change24h: 14.8 },
  { symbol: "USDT", name: "Tether USD", balance: 350.0, usdPrice: 1.0, change24h: 0.01 },
  { symbol: "ETH", name: "Ethereum", balance: 0.45, usdPrice: 3450.0, change24h: 3.2 },
  { symbol: "BTC", name: "Bitcoin", balance: 0.015, usdPrice: 88500.0, change24h: 4.6 },
];

const DEFAULT_P2P_OFFERS: P2POffer[] = [
  {
    id: "p2p-1",
    merchantName: "CyberNode_Prime",
    type: "buy",
    pricePerDC: 0.125,
    fiatCurrency: "USD",
    minLimit: 20,
    maxLimit: 1500,
    paymentMethods: ["Bank Transfer", "Wise", "PayPal"],
    completionRate: 99.4,
    totalOrders: 1420,
  },
  {
    id: "p2p-2",
    merchantName: "CryptoPay_Express",
    type: "buy",
    pricePerDC: 0.124,
    fiatCurrency: "USD",
    minLimit: 50,
    maxLimit: 5000,
    paymentMethods: ["Binance Pay", "Revolut"],
    completionRate: 98.8,
    totalOrders: 890,
  },
  {
    id: "p2p-3",
    merchantName: "FastSettle_Global",
    type: "sell",
    pricePerDC: 0.126,
    fiatCurrency: "USD",
    minLimit: 10,
    maxLimit: 2000,
    paymentMethods: ["Bank Transfer", "Cash App", "PayPal"],
    completionRate: 100.0,
    totalOrders: 654,
  },
  {
    id: "p2p-4",
    merchantName: "Velocity_Liquidity",
    type: "sell",
    pricePerDC: 0.127,
    fiatCurrency: "USD",
    minLimit: 100,
    maxLimit: 10000,
    paymentMethods: ["Wise", "Bank Transfer"],
    completionRate: 99.1,
    totalOrders: 2150,
  },
];

const DEFAULT_SOURCES: NewsSource[] = [
  {
    id: "src-1",
    name: "Google News RSS Crypto",
    url: "https://news.google.com/rss/search?q=crypto&hl=en-US&gl=US&ceid=US:en",
    type: "rss",
    active: true,
  },
  {
    id: "src-2",
    name: "CoinDesk Latest",
    url: "https://www.coindesk.com/arc/outboundfeeds/rss/",
    type: "rss",
    active: true,
  },
  {
    id: "src-3",
    name: "Cointelegraph Core",
    url: "https://cointelegraph.com/rss",
    type: "rss",
    active: false,
  },
];

const DEFAULT_TRANSACTIONS: Transaction[] = [
  {
    id: "tx-1",
    type: "mining_reward",
    amount: 28.5,
    symbol: "DC",
    hash: "0x3f9b...a192",
    timestamp: 1730190000000,
    status: "confirmed",
  },
  {
    id: "tx-2",
    type: "referral_bonus",
    amount: 15.0,
    symbol: "DC",
    hash: "0x7ca1...b844",
    timestamp: 1730132400000,
    status: "confirmed",
  },
  {
    id: "tx-3",
    type: "airdrop",
    amount: 100.0,
    symbol: "DC",
    hash: "0x98d4...ff21",
    timestamp: 1729960000000,
    status: "confirmed",
  },
];

const DEFAULT_SEED_WORDS = [
  "obsidian", "kinetic", "matrix", "beacon", "crypto", "quantum",
  "nebula", "cluster", "telemetry", "velocity", "protocol", "cipher"
];

class DcoinStore {
  private listeners: Set<() => void> = new Set();

  private isClient(): boolean {
    return typeof window !== "undefined";
  }

  private getItem<T>(key: string, fallback: T): T {
    if (!this.isClient()) return fallback;
    try {
      const data = localStorage.getItem(key);
      return data ? JSON.parse(data) : fallback;
    } catch {
      return fallback;
    }
  }

  private setItem<T>(key: string, value: T): void {
    if (!this.isClient()) return;
    try {
      localStorage.setItem(key, JSON.stringify(value));
      this.notify();
    } catch (e) {
      console.error("Storage error:", e);
    }
  }

  private notify() {
    this.listeners.forEach((cb) => {
      try {
        cb();
      } catch (e) {
        console.error(e);
      }
    });
  }

  public subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  // Users
  public getUsers(): User[] {
    return this.getItem<User[]>("dcoin_users", DEFAULT_USERS);
  }

  public getCurrentUser(): User {
    const users = this.getUsers();
    const currentId = this.getItem<string>("dcoin_current_user_id", users[1]?.id || users[0].id);
    const user = users.find((u) => u.id === currentId);
    return user || users[0];
  }

  public setCurrentUserId(id: string) {
    this.setItem("dcoin_current_user_id", id);
  }

  public updateUser(id: string, updates: Partial<User>) {
    const users = this.getUsers().map((u) => (u.id === id ? { ...u, ...updates } : u));
    this.setItem("dcoin_users", users);
  }

  public deleteUser(id: string) {
    const users = this.getUsers().filter((u) => u.id !== id);
    this.setItem("dcoin_users", users);
  }

  public registerUser(email: string, referralCodeEntered: string, role: Role = "user"): { success: boolean; error?: string; user?: User } {
    const users = this.getUsers();
    if (users.some((u) => u.email.toLowerCase() === email.toLowerCase())) {
      return { success: false, error: "Email already registered" };
    }

    const referrer = users.find(
      (u) => u.referralCode.toLowerCase() === referralCodeEntered.trim().toLowerCase()
    );

    if (!referrer && referralCodeEntered.trim() !== "DCOIN" && referralCodeEntered.trim() !== "ALPHA") {
      return { success: false, error: "Invalid referral code. A valid sponsor code is required." };
    }

    const newCode = "DC-" + Math.random().toString(36).substring(2, 6).toUpperCase() + "-" + Math.floor(10 + Math.random() * 90);
    const newUser: User = {
      id: "u-" + Math.floor(Math.random() * 1000000),
      email,
      role,
      referralCode: newCode,
      referredBy: referrer ? referrer.referralCode : "DCOIN",
      balance: 10.0,
      streakDays: 1,
    };

    users.push(newUser);
    this.setItem("dcoin_users", users);
    this.setCurrentUserId(newUser.id);

    if (referrer) {
      this.updateUser(referrer.id, { balance: referrer.balance + 15.0 });
      this.addTransaction({
        id: "tx-ref-" + Math.floor(Math.random() * 1000000),
        type: "referral_bonus",
        amount: 15.0,
        symbol: "DC",
        hash: "0x" + Math.random().toString(16).substring(2, 12),
        timestamp: 1730200000000,
        status: "confirmed",
      });
    }

    return { success: true, user: newUser };
  }

  public loginUser(email: string): { success: boolean; user?: User; error?: string } {
    const users = this.getUsers();
    const user = users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    if (!user) {
      return { success: false, error: "User not found. Please register first." };
    }
    this.setCurrentUserId(user.id);
    return { success: true, user };
  }

  public connectWallet(address: string) {
    const currentUser = this.getCurrentUser();
    this.updateUser(currentUser.id, { walletAddress: address });
  }

  // Token Balances & Portfolio
  public getTokenBalances(): TokenBalance[] {
    const user = this.getCurrentUser();
    const balances = this.getItem<TokenBalance[]>("dcoin_tokens", DEFAULT_TOKENS);
    const dcToken = balances.find((t) => t.symbol === "DC");
    if (dcToken) {
      dcToken.balance = user.balance;
    }
    return balances;
  }

  public updateTokenBalance(symbol: TokenSymbol, newBalance: number) {
    const tokens = this.getTokenBalances();
    const target = tokens.find((t) => t.symbol === symbol);
    if (target) {
      target.balance = Math.max(0, newBalance);
      this.setItem("dcoin_tokens", tokens);
      if (symbol === "DC") {
        const user = this.getCurrentUser();
        this.updateUser(user.id, { balance: target.balance });
      }
    }
  }

  // DEX Token Swap Engine
  public executeSwap(
    fromToken: TokenSymbol,
    toToken: TokenSymbol,
    fromAmount: number,
    slippage: number = 0.5
  ): { success: boolean; receivedAmount: number; error?: string } {
    const tokens = this.getTokenBalances();
    const source = tokens.find((t) => t.symbol === fromToken);
    const dest = tokens.find((t) => t.symbol === toToken);

    if (!source || !dest) {
      return { success: false, receivedAmount: 0, error: "Invalid token pair" };
    }
    if (source.balance < fromAmount) {
      return { success: false, receivedAmount: 0, error: `Insufficient ${fromToken} balance` };
    }

    const usdValue = fromAmount * source.usdPrice;
    const grossReceived = usdValue / dest.usdPrice;
    const feeMultiplier = 0.997; // 0.3% LP fee
    const slippageMultiplier = 1 - (slippage / 100);
    const netReceived = grossReceived * feeMultiplier * slippageMultiplier;

    this.updateTokenBalance(fromToken, source.balance - fromAmount);
    this.updateTokenBalance(toToken, dest.balance + netReceived);

    this.addTransaction({
      id: "tx-swap-" + Math.floor(Math.random() * 1000000),
      type: "swap",
      amount: netReceived,
      symbol: `${fromToken} → ${toToken}`,
      hash: "0x" + Math.random().toString(16).substring(2, 12),
      timestamp: 1730200000000,
      status: "confirmed",
    });

    return { success: true, receivedAmount: netReceived };
  }

  // P2P Escrow Engine
  public getP2POffers(): P2POffer[] {
    return this.getItem<P2POffer[]>("dcoin_p2p_offers", DEFAULT_P2P_OFFERS);
  }

  public getP2POrders(): P2POrder[] {
    return this.getItem<P2POrder[]>("dcoin_p2p_orders", []);
  }

  public createP2POrder(offer: P2POffer, dcAmount: number, paymentMethod: string): { success: boolean; order?: P2POrder; error?: string } {
    const user = this.getCurrentUser();
    if (offer.type === "sell" && user.balance < dcAmount) {
      return { success: false, error: "Insufficient DC balance for escrow lock" };
    }

    const order: P2POrder = {
      id: "p2p-ord-" + Math.floor(Math.random() * 1000000),
      offerId: offer.id,
      type: offer.type,
      merchantName: offer.merchantName,
      dcAmount,
      fiatAmount: Math.round(dcAmount * offer.pricePerDC * 100) / 100,
      fiatCurrency: offer.fiatCurrency,
      pricePerDC: offer.pricePerDC,
      paymentMethod,
      status: "escrow_locked",
      timestamp: 1730200000000,
    };

    if (offer.type === "sell") {
      this.updateTokenBalance("DC", user.balance - dcAmount);
    }

    const orders = this.getP2POrders();
    orders.unshift(order);
    this.setItem("dcoin_p2p_orders", orders);

    return { success: true, order };
  }

  public markP2PPaid(orderId: string) {
    const orders = this.getP2POrders();
    const order = orders.find((o) => o.id === orderId);
    if (order) {
      order.status = "paid";
      this.setItem("dcoin_p2p_orders", orders);
    }
  }

  public releaseP2PEscrow(orderId: string): boolean {
    const orders = this.getP2POrders();
    const order = orders.find((o) => o.id === orderId);
    if (!order) return false;

    order.status = "completed";
    this.setItem("dcoin_p2p_orders", orders);

    if (order.type === "buy") {
      const user = this.getCurrentUser();
      this.updateTokenBalance("DC", user.balance + order.dcAmount);
    }

    this.addTransaction({
      id: "tx-p2p-" + Math.floor(Math.random() * 1000000),
      type: "p2p_escrow",
      amount: order.dcAmount,
      symbol: "DC",
      hash: "0x" + Math.random().toString(16).substring(2, 12),
      timestamp: 1730200000000,
      status: "confirmed",
    });

    return true;
  }

  // Non-Custodial Multi-Wallet Engine
  public getNonCustodialWallet(): NonCustodialWallet {
    const fallback: NonCustodialWallet = {
      address: "0x71C8A9b2931F4F9e2b96e5D099C1284E9F",
      seedPhrase: DEFAULT_SEED_WORDS,
      isBackedUp: true,
    };
    return this.getItem<NonCustodialWallet>("dcoin_non_custodial_wallet", fallback);
  }

  public generateNewWallet(): NonCustodialWallet {
    const pool = [
      "apple", "banner", "canyon", "digital", "echo", "falcon", "galaxy",
      "harbor", "island", "jungle", "kinetic", "lunar", "matrix", "nexus",
      "obsidian", "pulse", "quantum", "radar", "stellar", "telemetry", "velocity"
    ];
    const words: string[] = [];
    for (let i = 0; i < 12; i++) {
      words.push(pool[Math.floor(Math.random() * pool.length)]);
    }
    const newAddress = "0x" + Array.from({ length: 40 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
    const newWallet: NonCustodialWallet = {
      address: newAddress,
      seedPhrase: words,
      isBackedUp: false,
    };
    this.setItem("dcoin_non_custodial_wallet", newWallet);
    this.connectWallet(newAddress);
    return newWallet;
  }

  public markWalletBackedUp() {
    const wallet = this.getNonCustodialWallet();
    wallet.isBackedUp = true;
    this.setItem("dcoin_non_custodial_wallet", wallet);
  }

  // Send Tokens
  public sendToken(token: TokenSymbol, recipient: string, amount: number): { success: boolean; error?: string } {
    const tokens = this.getTokenBalances();
    const target = tokens.find((t) => t.symbol === token);
    if (!target) return { success: false, error: "Token not found" };
    if (target.balance < amount) return { success: false, error: `Insufficient ${token} balance` };

    this.updateTokenBalance(token, target.balance - amount);
    this.addTransaction({
      id: "tx-send-" + Math.floor(Math.random() * 1000000),
      type: "transfer",
      amount,
      symbol: token,
      hash: "0x" + Math.random().toString(16).substring(2, 12),
      timestamp: 1730200000000,
      status: "confirmed",
    });

    return { success: true };
  }

  // Mining Engine
  public getMiningState(): MiningState {
    const fallback: MiningState = {
      running: true,
      startTime: 1730190000000,
      baseRatePerHour: 0.50,
      currentMultiplier: 2.5,
      lastClaimedAt: null,
      totalSessionEarned: 23.40,
      dailyStreak: 14,
    };
    return this.getItem<MiningState>("dcoin_mining_state", fallback);
  }

  public startMining() {
    const state = this.getMiningState();
    state.running = true;
    state.startTime = 1730200000000;
    this.setItem("dcoin_mining_state", state);
  }

  public pauseMining() {
    const state = this.getMiningState();
    state.running = false;
    this.setItem("dcoin_mining_state", state);
  }

  public claimSessionReward(): number {
    const state = this.getMiningState();
    const user = this.getCurrentUser();
    const amount = state.totalSessionEarned > 0 ? state.totalSessionEarned : 5.25;

    this.updateUser(user.id, { balance: user.balance + amount });
    state.totalSessionEarned = 0;
    state.startTime = 1730200000000;
    state.lastClaimedAt = 1730200000000;
    this.setItem("dcoin_mining_state", state);

    this.addTransaction({
      id: "tx-mine-" + Math.floor(Math.random() * 1000000),
      type: "mining_reward",
      amount,
      symbol: "DC",
      hash: "0x" + Math.random().toString(16).substring(2, 12),
      timestamp: 1730200000000,
      status: "confirmed",
    });

    return amount;
  }

  // News Sources
  public getNewsSources(): NewsSource[] {
    return this.getItem<NewsSource[]>("dcoin_news_sources", DEFAULT_SOURCES);
  }

  public addNewsSource(name: string, url: string, type: "rss" | "json_api" = "rss"): NewsSource {
    const sources = this.getNewsSources();
    const newSrc: NewsSource = {
      id: "src-" + Math.floor(Math.random() * 1000000),
      name,
      url,
      type,
      active: true,
    };
    sources.push(newSrc);
    this.setItem("dcoin_news_sources", sources);
    return newSrc;
  }

  public toggleNewsSource(id: string): boolean {
    const sources = this.getNewsSources();
    const src = sources.find((s) => s.id === id);
    if (src) {
      src.active = !src.active;
      this.setItem("dcoin_news_sources", sources);
      return src.active;
    }
    return false;
  }

  public deleteNewsSource(id: string) {
    const sources = this.getNewsSources().filter((s) => s.id !== id);
    this.setItem("dcoin_news_sources", sources);
  }

  // Transactions
  public getTransactions(): Transaction[] {
    return this.getItem<Transaction[]>("dcoin_transactions", DEFAULT_TRANSACTIONS);
  }

  public addTransaction(tx: Transaction) {
    const txs = this.getTransactions();
    txs.unshift(tx);
    this.setItem("dcoin_transactions", txs);
  }
}

export const store = new DcoinStore();