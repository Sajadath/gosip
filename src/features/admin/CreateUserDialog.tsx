"use client";

import { useState, type FormEvent } from "react";
import { sileo } from "sileo";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Spinner } from "@/components/ui/Spinner";
import { ApiError } from "@/features/chat/api";
import { LIMITS } from "@/shared/chat";
import { adminApi } from "./api";

export function CreateUserDialog({
  root,
  open,
  onOpenChange,
  onCreated,
}: {
  root:boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}) {
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [bio, setBio] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [saving, setSaving] = useState(false);

  const reset = () => {
    setDisplayName("");
    setUsername("");
    setPassword("");
    setBio("");
    setIsAdmin(false);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      await adminApi.createUser({
        displayName: displayName.trim(),
        username: username.trim(),
        password,
        bio: bio.trim(),
        isAdmin,
      });
      sileo.success({ title: `Created @${username.trim().toLowerCase().replace(/^@+/, "")}` });
      reset();
      onCreated();
      onOpenChange(false);
    } catch (error) {
      sileo.error({
        title: "Couldn't create user",
        description: error instanceof ApiError ? error.message : "Please check the form fields.",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}
      title="Create user account"
      description="Create a new Gosip user directly from the admin panel."
      className="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label htmlFor="admin-create-name" className="mb-1 block text-xs font-medium text-muted">
            Display name
          </label>
          <input
            id="admin-create-name"
            type="text"
            required
            maxLength={LIMITS.maxNameLength}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Jane Doe"
            className="h-10 w-full rounded-xl bg-input-pill px-3.5 text-sm text-ink outline-none ring-1 ring-line transition focus:ring-accent"
          />
        </div>

        <div>
          <label htmlFor="admin-create-username" className="mb-1 block text-xs font-medium text-muted">
            Username
          </label>
          <input
            id="admin-create-username"
            type="text"
            required
            minLength={LIMITS.minUsernameLength}
            maxLength={LIMITS.maxUsernameLength}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="janedoe"
            autoComplete="off"
            spellCheck={false}
            className="h-10 w-full rounded-xl bg-input-pill px-3.5 font-mono text-sm text-ink outline-none ring-1 ring-line transition focus:ring-accent"
          />
        </div>

        <div>
          <label htmlFor="admin-create-password" className="mb-1 block text-xs font-medium text-muted">
            Password (min {LIMITS.minPasswordLength} characters)
          </label>
          <input
            id="admin-create-password"
            type="password"
            required
            minLength={LIMITS.minPasswordLength}
            maxLength={LIMITS.maxPasswordLength}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            autoComplete="new-password"
            className="h-10 w-full rounded-xl bg-input-pill px-3.5 text-sm text-ink outline-none ring-1 ring-line transition focus:ring-accent"
          />
        </div>

        <div>
          <label htmlFor="admin-create-bio" className="mb-1 block text-xs font-medium text-muted">
            Bio (optional)
          </label>
          <textarea
            id="admin-create-bio"
            rows={2}
            maxLength={LIMITS.maxBioLength}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Short bio..."
            className="w-full resize-none rounded-xl bg-input-pill px-3.5 py-2 text-sm text-ink outline-none ring-1 ring-line transition focus:ring-accent"
          />
        </div>

{root&&        <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-line bg-raised/60 px-3.5 py-2.5">
          <span>
            <span className="block text-sm font-medium text-ink">Grant admin privileges</span>
            <span className="block text-xs text-muted">Allows full access to this admin panel</span>
          </span>
          <input
            type="checkbox"
            checked={isAdmin}
            onChange={(e) => setIsAdmin(e.target.checked)}
            className="size-4 accent-accent"
          />
        </label>}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={saving}>
            {saving && <Spinner className="size-4" />}
            Create user
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
