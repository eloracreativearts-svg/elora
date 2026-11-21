import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { CheckSquare, Square, Users } from 'lucide-react-native';
import { useTheme } from '../context/ThemeContext';
import { storeService } from '../services/storeService';
import { BottomSheet, Button, SearchBar } from './ui';

interface Personnel { _id: string; name: string; email: string }

export default function AssignedPersonnelFilter({ stage, selected, onChange }: {
  stage: 'RECCE' | 'INSTALLATION';
  selected: string[];
  onChange: (ids: string[]) => void;
}) {
  const { theme } = useTheme();
  const colors = theme.colors;
  const [personnel, setPersonnel] = useState<Personnel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState<string[]>([]);
  const label = stage === 'RECCE' ? 'Recce personnel' : 'Installation personnel';

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    storeService.getAssignedPersonnel(stage)
      .then((data) => { if (active) setPersonnel(data.personnel); })
      .catch(() => { if (active) setError(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [stage, attempt]);

  const toggle = (id: string) => setDraft((ids) => ids.includes(id) ? ids.filter((value) => value !== id) : [...ids, id]);
  const selectedName = personnel.find((person) => person._id === selected[0])?.name;
  const filtered = personnel.filter((person) => `${person.name} ${person.email}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <View style={{ marginTop: 10 }}>
      <Button variant="outline" icon={(color) => <Users size={16} color={color} />}
        label={selected.length ? `${label}: ${selected.length === 1 ? selectedName || '1 selected' : `${selected.length} selected`}` : `All ${label.toLowerCase()}`}
        onPress={() => { setDraft(selected); setSearch(''); setOpen(true); }} />
      <BottomSheet visible={open} onClose={() => setOpen(false)} title={label}
        subtitle="Filter stores by the people assigned to them"
        footer={<View style={{ flexDirection: 'row', gap: 10 }}>
          <Button label="Clear" variant="outline" flex onPress={() => setDraft([])} />
          <Button label="Apply" flex onPress={() => { onChange(draft); setOpen(false); }} />
        </View>}>
        <SearchBar value={search} onChangeText={setSearch} placeholder="Search personnel name..." />
        {loading ? <ActivityIndicator style={{ marginVertical: 20 }} color={colors.primary} /> : error ? (
          <Button label="Retry loading personnel" variant="outline" onPress={() => setAttempt((value) => value + 1)} />
        ) : filtered.length === 0 ? (
          <Text style={{ color: colors.textSecondary, paddingVertical: 20 }}>No assigned personnel found.</Text>
        ) : filtered.map((person) => {
          const checked = draft.includes(person._id);
          return <TouchableOpacity key={person._id} accessibilityRole="checkbox" accessibilityState={{ checked }}
            accessibilityLabel={`${person.name}, ${person.email}`} onPress={() => toggle(person._id)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border }}>
            {checked ? <CheckSquare size={20} color={colors.primary} /> : <Square size={20} color={colors.textSecondary} />}
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: '600' }}>{person.name || person.email}</Text>
              <Text style={{ color: colors.textSecondary, fontSize: 12 }}>{person.email}</Text>
            </View>
          </TouchableOpacity>;
        })}
      </BottomSheet>
    </View>
  );
}
