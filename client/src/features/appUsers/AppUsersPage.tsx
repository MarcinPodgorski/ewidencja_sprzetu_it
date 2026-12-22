import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { appUserCreateSchema, resetPasswordSchema, type AppUserCreateInput, type ResetPasswordInput } from 'shared';
import { useAuth } from '../../auth/AuthContext';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { DataTable, poOsobie, type Column } from '../../components/DataTable';
import { PageHeader } from '../../components/PageHeader';
import { SelectField, TextField } from '../../components/form/fields';
import { api, ApiError } from '../../lib/api';
import { appUsersApi } from '../entities';
import type { AppUser } from '../../types/entities';

export function AppUsersPage() {
  const { data: items, isLoading } = appUsersApi.useList();
  const createMutation = appUsersApi.useCreate();
  const updateMutation = appUsersApi.useUpdate();

  const [showCreate, setShowCreate] = useState(false);
  const [resetTarget, setResetTarget] = useState<AppUser | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const { user: zalogowany } = useAuth();
  const queryClient = useQueryClient();
  const [cel2fa, setCel2fa] = useState<AppUser | null>(null);
  const [resetuje2fa, setResetuje2fa] = useState(false);

  const createForm = useForm<AppUserCreateInput>({
    resolver: zodResolver(appUserCreateSchema),
    defaultValues: { imie: '', nazwisko: '', login: '', haslo: '', rola: 'USER' },
  });

  const resetForm = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { noweHaslo: '' },
  });

  async function onCreate(values: AppUserCreateInput) {
    try {
      await createMutation.mutateAsync(values);
      setShowCreate(false);
      createForm.reset();
    } catch (err) {
      setServerError(err instanceof ApiError ? err.message : 'Nie udało się utworzyć konta');
    }
  }

  async function onResetPassword(values: ResetPasswordInput) {
    if (!resetTarget) return;
    try {
      await api.put(`/app-users/${resetTarget.id}/reset-password`, values);
      setResetTarget(null);
      resetForm.reset();
    } catch (err) {
      setServerError(err instanceof ApiError ? err.message : 'Nie udało się zresetować hasła');
    }
  }

  async function onReset2fa() {
    if (!cel2fa) return;
    setResetuje2fa(true);
    try {
      await api.delete(`/app-users/${cel2fa.id}/2fa`);
      await queryClient.invalidateQueries({ queryKey: ['app-users'] });
      setServerError(null);
    } catch (err) {
      setServerError(err instanceof ApiError ? err.message : 'Nie udało się wyłączyć 2FA');
    } finally {
      setResetuje2fa(false);
      setCel2fa(null);
    }
  }

  function toggleActive(user: AppUser) {
    updateMutation.mutate({ id: user.id, data: { aktywny: !user.aktywny } });
  }

  const columns: Column<AppUser>[] = [
    { key: 'login', header: 'Login', render: (u) => u.login },
    { key: 'imie', header: 'Imię i nazwisko', render: (u) => `${u.imie} ${u.nazwisko}`, sortValue: (u) => poOsobie(u) },
    {
      key: 'rola',
      header: 'Rola',
      render: (u) => (
        <span className={`badge ${u.rola === 'ADMIN' ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300' : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300'}`}>
          {u.rola === 'ADMIN' ? 'admin' : 'user'}
        </span>
      ),
      sortValue: (u) => u.rola,
    },
    {
      key: 'aktywny',
      header: 'Status',
      render: (u) =>
        u.aktywny ? (
          <span className="badge bg-green-50 text-green-700 dark:bg-green-500/10 dark:text-green-400">aktywny</span>
        ) : (
          <span className="badge bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400">nieaktywny</span>
        ),
      sortValue: (u) => !u.aktywny,
    },
    {
      key: '2fa',
      header: '2FA',
      render: (u) =>
        u.totpWlaczonoAt ? (
          <span className="badge bg-green-50 text-green-700 dark:bg-green-500/10 dark:text-green-400">włączone</span>
        ) : (
          <span className={`badge ${u.rola === 'ADMIN' ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400' : 'bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400'}`}>
            wyłączone
          </span>
        ),
      sortValue: (u) => !u.totpWlaczonoAt,
    },
    {
      key: 'actions',
      header: '',
      render: (u) => (
        <div className="flex justify-end gap-3 text-sm">
          {u.totpWlaczonoAt && u.id !== zalogowany?.id && (
            <button type="button" className="text-red-600 hover:text-red-500 dark:text-red-400 dark:hover:text-red-300" onClick={() => setCel2fa(u)}>
              wyłącz 2FA
            </button>
          )}
          <button type="button" className="text-indigo-600 hover:text-indigo-500 dark:text-indigo-400 dark:hover:text-indigo-300" onClick={() => setResetTarget(u)}>
            reset hasła
          </button>
          <button type="button" className="text-gray-600 hover:text-gray-800 dark:text-gray-300 dark:hover:text-gray-100" onClick={() => toggleActive(u)}>
            {u.aktywny ? 'dezaktywuj' : 'aktywuj'}
          </button>
        </div>
      ),
      className: 'text-right',
    },
  ];

  return (
    <div>
      <PageHeader
        title="Konta aplikacji"
        actions={
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              setServerError(null);
              createForm.reset();
              setShowCreate(true);
            }}
          >
            + Nowe konto
          </button>
        }
      />

      {serverError && !showCreate && !resetTarget && <p className="field-error mb-3">{serverError}</p>}

      <DataTable columns={columns} items={items} isLoading={isLoading} getRowKey={(u) => u.id} emptyLabel="Brak kont" />

      <ConfirmDialog
        open={cel2fa !== null}
        title={`Wyłączyć 2FA dla konta ${cel2fa?.login ?? ''}?`}
        description="Użyj, gdy ktoś zgubił telefon i kody zapasowe. Do zalogowania wystarczy wtedy samo hasło, dopóki właściciel konta nie włączy 2FA ponownie."
        confirmLabel="Wyłącz 2FA"
        danger
        busy={resetuje2fa}
        onConfirm={onReset2fa}
        onCancel={() => setCel2fa(null)}
      />

      {showCreate && (
        <div className="modal-overlay">
          <div className="modal-panel w-full max-w-sm">
            <h2 className="mb-4 text-base font-semibold text-gray-900 dark:text-gray-100">Nowe konto aplikacji</h2>
            <form onSubmit={createForm.handleSubmit(onCreate)} className="space-y-4">
              <TextField label="Imię" registration={createForm.register('imie')} error={createForm.formState.errors.imie} required />
              <TextField label="Nazwisko" registration={createForm.register('nazwisko')} error={createForm.formState.errors.nazwisko} required />
              <TextField label="Login" registration={createForm.register('login')} error={createForm.formState.errors.login} required />
              <TextField label="Hasło" type="password" registration={createForm.register('haslo')} error={createForm.formState.errors.haslo} required />
              <SelectField
                label="Rola"
                registration={createForm.register('rola')}
                options={[
                  { value: 'USER', label: 'user' },
                  { value: 'ADMIN', label: 'admin' },
                ]}
                error={createForm.formState.errors.rola}
              />
              {serverError && <p className="field-error">{serverError}</p>}
              <div className="flex justify-end gap-2">
                <button type="button" className="btn-secondary" onClick={() => setShowCreate(false)}>
                  Anuluj
                </button>
                <button type="submit" className="btn-primary" disabled={createForm.formState.isSubmitting}>
                  {createForm.formState.isSubmitting ? 'Zapisywanie…' : 'Utwórz'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {resetTarget && (
        <div className="modal-overlay">
          <div className="modal-panel w-full max-w-sm">
            <h2 className="mb-4 text-base font-semibold text-gray-900 dark:text-gray-100">
              Reset hasła — {resetTarget.login}
            </h2>
            <form onSubmit={resetForm.handleSubmit(onResetPassword)} className="space-y-4">
              <TextField
                label="Nowe hasło"
                type="password"
                registration={resetForm.register('noweHaslo')}
                error={resetForm.formState.errors.noweHaslo}
                required
              />
              {serverError && <p className="field-error">{serverError}</p>}
              <div className="flex justify-end gap-2">
                <button type="button" className="btn-secondary" onClick={() => setResetTarget(null)}>
                  Anuluj
                </button>
                <button type="submit" className="btn-primary" disabled={resetForm.formState.isSubmitting}>
                  {resetForm.formState.isSubmitting ? 'Zapisywanie…' : 'Zresetuj hasło'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
