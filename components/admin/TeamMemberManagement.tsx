'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PencilLine, Plus, Upload, Users, UserCheck, XCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import TeamMemberAvatar from '@/components/admin/TeamMemberAvatar';
import { cn } from '@/lib/utils';

type TeamMember = {
  id: string;
  user_id: string | null;
  display_name: string;
  title: string;
  bio: string | null;
  avatar_url: string | null;
  display_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

type Props = {
  initialMembers: TeamMember[];
};

type FormData = {
  display_name: string;
  title: string;
  bio: string;
  avatar_url: string;
  display_order: number;
  is_active: boolean;
};

const emptyForm: FormData = {
  display_name: '',
  title: 'Team Member',
  bio: '',
  avatar_url: '',
  display_order: 0,
  is_active: true,
};

function memberToForm(member: TeamMember): FormData {
  return {
    display_name: member.display_name,
    title: member.title,
    bio: member.bio ?? '',
    avatar_url: member.avatar_url ?? '',
    display_order: member.display_order,
    is_active: member.is_active,
  };
}

export default function TeamMemberManagement({ initialMembers }: Props) {
  const router = useRouter();
  const [members, setMembers] = useState(initialMembers);
  const [actionError, setActionError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Create form state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [createForm, setCreateForm] = useState<FormData>(emptyForm);
  const createFileRef = useRef<HTMLInputElement>(null);

  // Edit state
  const [editTarget, setEditTarget] = useState<TeamMember | null>(null);
  const [editForm, setEditForm] = useState<FormData>(emptyForm);
  const editFileRef = useRef<HTMLInputElement>(null);

  // Avatar upload state (shared for both forms, keyed by which is active)
  const [avatarUploading, setAvatarUploading] = useState(false);

  const activeCount = members.filter((m) => m.is_active).length;
  const inactiveCount = members.filter((m) => !m.is_active).length;

  function openEdit(member: TeamMember) {
    setEditTarget(member);
    setEditForm(memberToForm(member));
    setShowCreateForm(false);
    setActionError(null);
  }

  function openCreate() {
    setShowCreateForm(true);
    setEditTarget(null);
    setCreateForm({ ...emptyForm, display_order: members.length });
    setActionError(null);
  }

  async function handleAvatarChange(
    file: File,
    setForm: (f: FormData) => void,
    currentForm: FormData,
    memberId?: string
  ) {
    setAvatarUploading(true);
    setActionError(null);

    try {
      const fd = new FormData();
      fd.append('avatar', file);
      if (memberId) fd.append('memberId', memberId);

      const res = await fetch('/api/admin/team-members/avatar', {
        method: 'POST',
        body: fd,
      });

      if (!res.ok) {
        const payload = (await res.json()) as { message?: string };
        throw new Error(payload.message ?? 'Failed to upload avatar.');
      }

      const { avatarUrl } = (await res.json()) as { avatarUrl: string };
      setForm({ ...currentForm, avatar_url: avatarUrl });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to upload avatar.');
    } finally {
      setAvatarUploading(false);
    }
  }

  async function handleCreate() {
    if (!createForm.display_name.trim() || !createForm.title.trim()) {
      setActionError('Display name and title are required.');
      return;
    }

    setLoading(true);
    setActionError(null);

    try {
      const res = await fetch('/api/admin/team-members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          display_name: createForm.display_name.trim(),
          title: createForm.title.trim(),
          bio: createForm.bio.trim() || null,
          avatar_url: createForm.avatar_url.trim() || null,
          display_order: createForm.display_order,
        }),
      });

      if (!res.ok) {
        const payload = (await res.json()) as { message?: string };
        throw new Error(payload.message ?? 'Failed to create team member.');
      }

      const { data } = (await res.json()) as { data: TeamMember };
      setMembers((prev) => [...prev, data]);
      setShowCreateForm(false);
      setCreateForm(emptyForm);
      router.refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to create team member.');
    } finally {
      setLoading(false);
    }
  }

  async function handleEditSave() {
    if (!editTarget) return;
    if (!editForm.display_name.trim() || !editForm.title.trim()) {
      setActionError('Display name and title are required.');
      return;
    }

    setLoading(true);
    setActionError(null);

    try {
      const res = await fetch(`/api/admin/team-members/${editTarget.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          display_name: editForm.display_name.trim(),
          title: editForm.title.trim(),
          bio: editForm.bio.trim() || null,
          avatar_url: editForm.avatar_url.trim() || null,
          display_order: editForm.display_order,
          is_active: editForm.is_active,
        }),
      });

      if (!res.ok) {
        const payload = (await res.json()) as { message?: string };
        throw new Error(payload.message ?? 'Failed to update team member.');
      }

      const { data } = (await res.json()) as { data: TeamMember };
      setMembers((prev) => prev.map((m) => (m.id === data.id ? data : m)));
      setEditTarget(null);
      router.refresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update team member.');
    } finally {
      setLoading(false);
    }
  }

  function renderAvatarUpload(
    form: FormData,
    setForm: (f: FormData) => void,
    fileRef: React.RefObject<HTMLInputElement | null>,
    memberId?: string
  ) {
    return (
      <div className="space-y-2">
        <Label>Photo</Label>
        <div className="flex items-center gap-4">
          {/* Preview */}
          <TeamMemberAvatar
            name={form.display_name || '?'}
            avatarUrl={form.avatar_url || null}
            size="sm"
            className="shrink-0"
          />

          {/* Upload button */}
          <div className="flex-1 space-y-1">
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/gif,image/webp"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleAvatarChange(file, setForm, form, memberId);
                // Reset so the same file can be re-selected
                e.target.value = '';
              }}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-2"
              disabled={avatarUploading || loading}
              onClick={() => fileRef.current?.click()}
            >
              <Upload className="h-3.5 w-3.5" />
              {avatarUploading ? 'Uploading…' : 'Upload photo'}
            </Button>
            <p className="text-xs text-muted-foreground">JPEG, PNG, GIF or WEBP – max 2 MB</p>
          </div>
        </div>
      </div>
    );
  }

  function renderForm(
    form: FormData,
    setForm: (f: FormData) => void,
    isEdit: boolean,
    fileRef: React.RefObject<HTMLInputElement | null>,
    memberId?: string
  ) {
    return (
      <div className="space-y-4 rounded-3xl border border-border bg-gradient-to-br from-background via-background to-primary/5 p-5 shadow-sm">
        <h3 className="text-lg font-semibold text-foreground">
          {isEdit ? 'Edit Team Member' : 'Add Team Member'}
        </h3>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="display_name">Display Name *</Label>
            <Input
              id="display_name"
              value={form.display_name}
              onChange={(e) => setForm({ ...form, display_name: e.target.value })}
              placeholder="Full name"
              maxLength={100}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="title">Title *</Label>
            <Input
              id="title"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g. Developer, Designer"
              maxLength={100}
              required
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="bio">Bio</Label>
          <Textarea
            id="bio"
            value={form.bio}
            onChange={(e) => setForm({ ...form, bio: e.target.value })}
            placeholder="Short biography (optional)"
            maxLength={500}
            rows={3}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {renderAvatarUpload(form, setForm, fileRef, memberId)}
          <div className="space-y-2">
            <Label htmlFor="display_order">Display Order</Label>
            <Input
              id="display_order"
              type="number"
              min={0}
              value={form.display_order}
              onChange={(e) =>
                setForm({ ...form, display_order: Math.max(0, parseInt(e.target.value) || 0) })
              }
            />
          </div>
        </div>

        {isEdit && (
          <div className="flex items-center gap-2">
            <input
              id="is_active"
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
              className="h-4 w-4 rounded border-border"
            />
            <Label htmlFor="is_active" className="cursor-pointer">
              Active (visible on About page)
            </Label>
          </div>
        )}

        <div className="flex gap-2 pt-2">
          <Button
            onClick={isEdit ? handleEditSave : handleCreate}
            disabled={loading || avatarUploading}
          >
            {loading ? 'Saving…' : isEdit ? 'Save Changes' : 'Create Member'}
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              if (isEdit) setEditTarget(null);
              else setShowCreateForm(false);
              setActionError(null);
            }}
            disabled={loading || avatarUploading}
          >
            Cancel
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Stat cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-3xl border border-border bg-gradient-to-br from-background via-background to-primary/5 p-4 text-center shadow-sm sm:text-left">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            <Users className="h-3.5 w-3.5 text-primary" />
            Total Members
          </div>
          <p className="mt-3 text-2xl font-semibold text-foreground">{members.length}</p>
        </div>
        <div className="rounded-3xl border border-border bg-gradient-to-br from-background via-background to-primary/5 p-4 text-center shadow-sm sm:text-left">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            <UserCheck className="h-3.5 w-3.5 text-primary" />
            Active
          </div>
          <p className="mt-3 text-2xl font-semibold text-foreground">{activeCount}</p>
        </div>
        <div className="rounded-3xl border border-border bg-gradient-to-br from-background via-background to-primary/5 p-4 text-center shadow-sm sm:text-left">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            <XCircle className="h-3.5 w-3.5 text-muted-foreground" />
            Inactive
          </div>
          <p className="mt-3 text-2xl font-semibold text-foreground">{inactiveCount}</p>
        </div>
      </div>

      {/* Error display */}
      {actionError && (
        <div className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
          {actionError}
          <button className="ml-2 underline" onClick={() => setActionError(null)}>
            Dismiss
          </button>
        </div>
      )}

      {/* Add button */}
      {!showCreateForm && !editTarget && (
        <Button onClick={openCreate} className="gap-2">
          <Plus className="h-4 w-4" />
          Add Team Member
        </Button>
      )}

      {/* Create form */}
      {showCreateForm && renderForm(createForm, setCreateForm, false, createFileRef)}

      {/* Edit form */}
      {editTarget && renderForm(editForm, setEditForm, true, editFileRef, editTarget.id)}

      {/* Member list */}
      <div className="space-y-3">
        {members.length > 0 ? (
          members.map((member) => (
            <Card key={member.id}>
              <CardContent className="flex items-center gap-4 px-6 py-4">
                <TeamMemberAvatar
                  name={member.display_name}
                  avatarUrl={member.avatar_url}
                  size="sm"
                  className="shrink-0"
                />

                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-foreground">{member.display_name}</p>
                  <p className="truncate text-sm text-muted-foreground">{member.title}</p>
                  {member.bio && (
                    <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">{member.bio}</p>
                  )}
                </div>

                <span className="hidden shrink-0 text-xs text-muted-foreground sm:block">
                  #{member.display_order}
                </span>

                <Badge
                  variant="outline"
                  className={cn(
                    'shrink-0',
                    member.is_active
                      ? 'border-green-500/20 bg-green-500/10 text-green-700'
                      : 'border-border bg-muted text-muted-foreground'
                  )}
                >
                  {member.is_active ? 'Active' : 'Inactive'}
                </Badge>

                <Button
                  size="sm"
                  variant="outline"
                  className="shrink-0 gap-1.5"
                  onClick={() => openEdit(member)}
                  disabled={loading}
                >
                  <PencilLine className="h-3.5 w-3.5" />
                  Edit
                </Button>
              </CardContent>
            </Card>
          ))
        ) : (
          <Card>
            <CardContent className="py-12 text-center text-sm text-muted-foreground">
              No team members yet. Click &quot;Add Team Member&quot; to get started.
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
