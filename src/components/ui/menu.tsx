"use client";

import * as Menu from "@radix-ui/react-dropdown-menu";
import type { ComponentProps, ReactNode } from "react";

export const DropdownMenu = Menu.Root;
export const MenuTrigger = Menu.Trigger;
export function MenuContent({ children, ...props }: { children: ReactNode } & ComponentProps<typeof Menu.Content>) {
  return <Menu.Portal><Menu.Content className="menu" align="end" sideOffset={4} collisionPadding={8} {...props}>{children}</Menu.Content></Menu.Portal>;
}
export function MenuItem(props: ComponentProps<typeof Menu.Item>) {
  return <Menu.Item className="menu-item" {...props} />;
}
