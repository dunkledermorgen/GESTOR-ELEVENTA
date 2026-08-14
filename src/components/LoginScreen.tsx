import React, { useState, useEffect } from 'react';
import { UserAccount } from '../types';
import { DEFAULT_USERS, checkUserPassword } from './UserDatabase';
import { Shield, Lock, User, PlusCircle, TrendingUp, History, Check, LogOut, ChevronDown } from 'lucide-react';

interface LoginScreenProps {
  onLogin: (user: UserAccount) => void;
  onSelectKardex: () => void;
  onOpenHistory: () => void;
  branch: string;
}

export default function LoginScreen({ onLogin, onSelectKardex, onOpenHistory, branch }: LoginScreenProps) {
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [selectedUserVal, setSelectedUserVal] = useState<string>(''); // username or special values
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [manualName, setManualName] = useState('');

  useEffect(() => {
    const stored = localStorage.getItem('omega_users');
    if (stored) {
      try {
        const parsed: UserAccount[] = JSON.parse(stored);
        const seenIds = new Set<string>();
        const seenNames = new Set<string>();
        const uniqueParsed: UserAccount[] = [];
        for (const u of parsed) {
          const nameKey = (u.username || '').toLowerCase();
          if (u.id && !seenIds.has(u.id) && nameKey && !seenNames.has(nameKey)) {
            seenIds.add(u.id);
            seenNames.add(nameKey);
            uniqueParsed.push(u);
          }
        }

        let merged = [...uniqueParsed];
        let hasNew = false;
        for (const defU of DEFAULT_USERS) {
          if (!seenNames.has(defU.username.toLowerCase()) && !seenIds.has(defU.id)) {
            merged.push(defU);
            seenNames.add(defU.username.toLowerCase());
            seenIds.add(defU.id);
            hasNew = true;
          }
        }
        if (hasNew || uniqueParsed.length !== parsed.length) {
          localStorage.setItem('omega_users', JSON.stringify(merged));
        }
        setUsers(merged);
      } catch (e) {
        setUsers(DEFAULT_USERS);
      }
    } else {
      setUsers(DEFAULT_USERS);
      localStorage.setItem('omega_users', JSON.stringify(DEFAULT_USERS));
    }
  }, []);

  // Filter users by active branch and non-hidden status
  const visibleUsers = users.filter(u => !u.hidden);
  const branchFilteredUsers = branch
    ? visibleUsers.filter(u => !u.branch || u.branch === 'ALL' || u.branch.toUpperCase() === branch.toUpperCase())
    : visibleUsers;

  const displayUsers = branchFilteredUsers.length > 0 ? branchFilteredUsers : visibleUsers;

  // Set the first available user as default selected on load
  useEffect(() => {
    if (displayUsers.length > 0) {
      const exists = displayUsers.some(u => u.username === selectedUserVal);
      if (!exists && selectedUserVal !== '__manual__') {
        setSelectedUserVal(displayUsers[0].username);
      }
    }
  }, [displayUsers, selectedUserVal]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (selectedUserVal === '__manual__') {
      const trimmed = manualName.trim();
      if (!trimmed) {
        setError('Por favor ingresa tu nombre completo.');
        return;
      }

      const manualUser: UserAccount = {
        id: `usr-manual-${Date.now()}`,
        username: trimmed.toLowerCase().replace(/\s+/g, '_'),
        role: 'supervisor', // Elevated rank for manual operators so they can upload data
        fullName: trimmed,
        email: `${trimmed.toLowerCase().replace(/\s+/g, '')}@omega.farmacia`,
        lastLogin: new Date().toISOString().slice(0, 16).replace('T', ' '),
        createdAt: new Date().toISOString().slice(0, 10),
        isCentralized: false,
        password: '', // manual has no password
        branch: branch || 'ALL'
      };
      onLogin(manualUser);
      return;
    }

    const targetUser = users.find(u => u.username === selectedUserVal);
    if (!targetUser) {
      setError('Por favor selecciona un usuario.');
      return;
    }

    const isCorrect = checkUserPassword(targetUser, password);

    if (isCorrect) {
      onLogin(targetUser);
    } else {
      setError('Contraseña incorrecta. Por favor intente de nuevo.');
    }
  };

  return (
    <div className="max-w-md mx-auto my-8 animate-fadeIn p-1">
      {/* Eleventa Desktop Window Container */}
      <div className="bg-[#EAECEF] rounded-lg shadow-2xl border-2 border-[#1E4078] overflow-hidden text-[#1C2836]">
        
        {/* Header Titlebar with Eleventa Blue Gradient */}
        <div className="eleventa-titlebar px-4 py-3 flex items-center justify-between text-white border-b-2 border-[#0E2242]">
          <div className="flex items-center gap-3">
            <div className="p-1.5 bg-white/10 rounded border border-white/20 shadow-inner">
              <Shield className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xs font-black uppercase tracking-wider leading-none text-white">
                  eleventa - Comenzar nuevo turno
                </h2>
                <span className="bg-[#002B99] text-white text-[8px] px-1.5 py-0.5 rounded font-black uppercase tracking-wider border border-white/30">
                  BambuCode
                </span>
              </div>
              <p className="text-[10px] text-blue-100 font-semibold mt-1">Sucursal Activa: {branch}</p>
            </div>
          </div>
        </div>

        {/* Content Panel */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 bg-[#F2F4F7]">
          <p className="text-xs text-[#1C2836] font-semibold leading-relaxed mb-3">
            Por favor ingresa tu usuario y contraseña para continuar.
          </p>

          {/* User selector Dropdown */}
          <div className="space-y-1">
            <label className="block text-[10.5px] font-extrabold text-[#1A2B42] uppercase tracking-wider">
              Usuario:
            </label>
            <div className="relative">
              <select
                value={selectedUserVal}
                onChange={(e) => {
                  setSelectedUserVal(e.target.value);
                  setError('');
                }}
                className="w-full appearance-none eleventa-input font-bold uppercase text-[#1C2836] bg-white pr-10 focus:ring-2 focus:ring-[#0066CC]"
              >
                {displayUsers.map((u, idx) => (
                  <option key={`${u.id}-${idx}`} value={u.username}>
                    {u.fullName} {u.branch && u.branch !== 'ALL' ? `[${u.branch}]` : ''}
                  </option>
                ))}
                <option value="__manual__">✍️ REGISTRO MANUAL / OPERADOR NUEVO</option>
              </select>
              <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-[#1A2B42]">
                <ChevronDown className="w-4 h-4" />
              </div>
            </div>
          </div>

          {/* Dynamic field for manual name */}
          {selectedUserVal === '__manual__' && (
            <div className="space-y-1 animate-scaleUp">
              <label className="block text-[10.5px] font-extrabold text-[#1A2B42] uppercase tracking-wider">
                Nombre Completo del Operador:
              </label>
              <input
                type="text"
                placeholder="Ej. Adrian Guzman"
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                autoFocus
                className="w-full eleventa-input font-bold uppercase text-[#1C2836] bg-white focus:ring-2 focus:ring-[#0066CC]"
                required
              />
            </div>
          )}

          {/* Password field - only show if not manual operator */}
          {selectedUserVal !== '__manual__' && (
            <div className="space-y-1">
              <label className="block text-[10.5px] font-extrabold text-[#1A2B42] uppercase tracking-wider">
                Contraseña:
              </label>
              <div className="relative">
                <input
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError('');
                  }}
                  className="w-full eleventa-input font-mono text-[#1C2836] bg-white pl-9 focus:ring-2 focus:ring-[#0066CC]"
                  required
                />
                <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-[#5A6578]">
                  <Lock className="w-4 h-4" />
                </div>
              </div>
            </div>
          )}

          {error && (
            <div className="bg-[#F8D7DA] border border-[#F5C6CB] text-[#721C24] text-[10px] font-bold px-3 py-2 rounded leading-relaxed">
              ⚠️ {error}
            </div>
          )}

          {/* Buttons Side-by-Side */}
          <div className="grid grid-cols-2 gap-3 pt-3">
            <button
              type="submit"
              className="eleventa-btn-primary py-2.5 text-xs flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
            >
              <Check className="w-4 h-4 text-[#002B99]" />
              Acceder
            </button>
            <button
              type="button"
              onClick={() => {
                setPassword('');
                setError('');
                if (displayUsers.length > 0) {
                  setSelectedUserVal(displayUsers[0].username);
                }
              }}
              className="eleventa-btn py-2.5 text-xs flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
            >
              <LogOut className="w-4 h-4 text-[#5A6578]" />
              Salir
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
