"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Pickaxe, Users, Newspaper, Wallet, Store } from "lucide-react";

export default function BottomNav() {
  const pathname = usePathname();

  const navItems = [
    {
      label: "Mine",
      href: "/",
      icon: Pickaxe,
      isActive: pathname === "/",
    },
    {
      label: "Referrals",
      href: "/user",
      icon: Users,
      isActive: pathname === "/user",
    },
    {
      label: "News",
      href: "/news",
      icon: Newspaper,
      isActive: pathname === "/news",
    },
    {
      label: "Wallet",
      href: "/wallet",
      icon: Wallet,
      isActive: pathname === "/wallet",
    },
    {
      label: "P2P",
      href: "/p2p",
      icon: Store,
      isActive: pathname === "/p2p",
    },
  ];

  return (
    <nav className="fixed bottom-0 inset-x-0 z-50 pb-safe bg-[#0a0e18]/95 backdrop-blur-2xl border-t border-[#1e293b] shadow-[0_-4px_24px_rgba(0,0,0,0.6)]">
      <div className="flex justify-around items-center h-16 max-w-md mx-auto px-2">
        {navItems.map((item) => {
          const IconComponent = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center gap-1 w-16 h-12 rounded-xl transition-all ${
                item.isActive
                  ? "text-primary font-bold drop-shadow-[0_0_8px_rgba(78,222,163,0.5)]"
                  : "text-[#94a3b8] hover:text-[#dfe2f1]"
              }`}
            >
              <IconComponent className="w-5 h-5 transition-transform group-hover:scale-110" />
              <span className="text-[11px] font-semibold tracking-wide">
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
