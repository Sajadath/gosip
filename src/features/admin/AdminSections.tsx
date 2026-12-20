import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  Activity,
  MessagesSquare,
  Archive,
  Users,
  UserPlus,
  LockKeyhole,
  KeyRound,
  Globe,
  ChevronDown,
  Check,
} from "lucide-react";
import { DropdownMenu, Tabs } from "radix-ui";
import { motion } from "motion/react";
import { sileo } from "sileo";
import { Health } from "./Health";
import { Rooms } from "./Rooms";
import { Invites } from "./Invites";
import type { Sample } from "@/server/metrics";
import { menuContentClass, menuItemClass } from "@/components/ui/menu";
import { Button } from "@/components/ui/Button";
import { Backup } from "./Backup";
import type { Verified } from "@/server/restore";

const tabs = [
  ["users", "Users", Users],
  ["rooms", "Rooms", MessagesSquare],
  ["backup", "Backup", Archive],
  ["health", "Server health", Activity],
  ["registration", "Registration", UserPlus],
] as const;
export type Section = (typeof tabs)[number][0];
const policies = [
  ["open", "Open", "Anyone can create an account.", Globe],
  ["invite", "Invite only", "A registration code is required.", KeyRound],
  ["closed", "Admin only", "Only administrators can add users.", LockKeyhole],
] as const;
export type System = {
  history: Sample[];
  cores: number;
  registration: string;
  inviteReady: boolean;
  pending: Verified | null;
  free: number;
  total: number;
  online: number;
  memory: number;
  uptime: number;
};
const system = "/api/admin/system";
async function getSystem(): Promise<System> {
  const res = await fetch(system);
  if (!res.ok) throw Error();
  return res.json();
}
export function AdminSections({ section, change }: { section: Section; change: (v: Section) => void }) {
  const { data, refetch, isError, isFetching } = useQuery({
    queryKey: ["admin", "system"],
    queryFn: getSystem,
    enabled: section !== "users",
    refetchInterval: section === "health" ? 5000 : false,
    staleTime: 0,
  });
  useEffect(() => {
    const initial = location.hash.slice(1);
    if (tabs.some(([key]) => key === initial)) change(initial as Section);
    const error = sessionStorage.getItem("restore-error");
    if (error) {
      sessionStorage.removeItem("restore-error");
      sileo.error({ title: error });
    }
  }, [change]);
  return (
    <Tabs.Root
      value={section}
      onValueChange={(v) => {
        change(v as Section);
        history.replaceState(history.state, "", "#" + v);
      }}
    >
      <Tabs.List
        aria-label="Administration"
        className="mb-6 grid grid-cols-2 border-b border-line sm:flex sm:gap-5"
      >
        {tabs.map(([key, label, Icon]) => (
          <Tabs.Trigger
            key={key}
            value={key}
            className="relative flex items-center justify-center gap-2 px-2 py-3 text-sm font-semibold text-muted transition-colors hover:text-ink data-[state=active]:text-accent-text"
          >
            <Icon size={16} />
            {label}
            {key === section && (
              <motion.span
                layoutId="admin-tab"
                transition={{ type: "spring", stiffness: 440, damping: 36 }}
                className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-accent"
              />
            )}
          </Tabs.Trigger>
        ))}
      </Tabs.List>
      {section !== "users" && (
        <Tabs.Content value={section}>
          <motion.div
            key={section}
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            className={section === "backup" ? "mx-auto max-w-3xl pt-2" : "pt-2"}
          >
            {section === "rooms" ? (
              <Rooms />
            ) : !data ? (
              isError ? (
                <Button onClick={() => void refetch()}>Retry</Button>
              ) : (
                <p>Loading...</p>
              )
            ) : section === "backup" ? (
              <Backup pending={data.pending} refresh={refetch} />
            ) : section === "registration" ? (
              <Registration data={data} refresh={refetch} />
            ) : (
              <Health data={data} refresh={refetch} loading={isFetching} error={isError} />
            )}
          </motion.div>
        </Tabs.Content>
      )}
    </Tabs.Root>
  );
}
function Registration({ data, refresh }: { data: System; refresh: () => Promise<unknown> }) {
  const [saving, set] = useState(false);
  const [, label, description, Icon] = policies.find(([key]) => key === data.registration) ?? policies[0];
  async function save(value: string) {
    set(true);
    try {
      const res = await fetch(system, { method: "POST", body: JSON.stringify(value) });
      if (!res.ok) throw Error();
      await refresh();
      sileo.success({ title: "Registration updated" });
    } catch {
      sileo.error({ title: "Registration unchanged" });
    } finally {
      set(false);
    }
  }
  return (
    <>
      <h2 className="text-lg font-semibold">Account registration</h2>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-y border-line py-5">
        <div>
          <h3 className="font-medium">New accounts</h3>
          <p className="mt-1 text-sm text-muted">{description}</p>
        </div>
        <DropdownMenu.Root>
          <DropdownMenu.Trigger
            disabled={saving}
            className="group flex min-w-48 items-center gap-2 rounded-xl border border-line-strong bg-surface px-4 py-3 text-sm font-semibold hover:bg-raised"
          >
            <Icon className="text-accent-text" size={16} />
            {saving ? "Saving..." : label}
            <ChevronDown size={16} className="ml-auto transition-transform group-data-[state=open]:rotate-180" />
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              className={menuContentClass + " w-80"}
              align="end"
              sideOffset={8}
              collisionPadding={12}
            >
              <DropdownMenu.RadioGroup value={data.registration} onValueChange={(v) => void save(v)}>
                {policies.map(([value, name, desc, Symbol]) => (
                  <DropdownMenu.RadioItem
                    key={value}
                    value={value}
                    className={menuItemClass + " !h-auto py-3"}
                    disabled={value === "invite" && !data.inviteReady}
                  >
                    <Symbol />
                    <div className="flex-1">
                      <div className="font-semibold">{name}</div>
                      <div className="mt-0.5 text-xs text-muted">
                        {value === "invite" && !data.inviteReady ? "Add or enable an invite code first." : desc}
                      </div>
                    </div>
                    <DropdownMenu.ItemIndicator>
                      <Check className="!text-accent-text" />
                    </DropdownMenu.ItemIndicator>
                  </DropdownMenu.RadioItem>
                ))}
              </DropdownMenu.RadioGroup>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>
      <Invites refresh={refresh} policy={data.registration} />
    </>
  );
}
