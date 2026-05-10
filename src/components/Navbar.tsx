"use client";

import Link from "next/link";
import { ReactNode } from "react";
import { FaEyeDropper } from "react-icons/fa6";

export default function Navbar() {
  return (
    <nav className="flex items-center justify-center gap-10 px-6 pt-4 pb-2">
      <NavLink href="/">Home</NavLink>
      <NavLink href="/"><LogoIcon /></NavLink>
      <NavLink href="/result">Result</NavLink>
    </nav>
  );
}

type NavLinkProps = {
  href: string;
  children: ReactNode;
};

function NavLink({ href, children }: NavLinkProps) {
  return (
    <Link
      href={href}
      className="text-white text-xs sm:text-sm font-medium tracking-wider drop-shadow hover:opacity-75 transition-opacity"
    >
      {children}
    </Link>
  );
}

function LogoIcon() {
  return (
    <div className="flex h-9 w-9 items-center justify-center">
      <FaEyeDropper className="h-5 w-5 text-white" aria-label="Tint Vogue logo" />
    </div>
  );
}
