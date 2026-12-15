import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useSheetColors } from '@/components/ui/sheet-kit';

interface ExerciseCustomAddRowProps {
  category: string;
  onAdd: (name: string, category: string) => Promise<'added' | 'duplicate' | 'empty' | 'invalid'>;
  accentColor: string;
  sunkenColor: string;
  borderColor: string;
  textColor: string;
  textFaintColor: string;
}

export function ExerciseCustomAddRow({
  category,
  onAdd,
  accentColor,
  sunkenColor,
  borderColor,
  textColor,
  textFaintColor,
}: ExerciseCustomAddRowProps) {
  const C = useSheetColors();
  const [expanded, setExpanded] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleClose = () => {
    setExpanded(false);
    setName('');
    setError(null);
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    const result = await onAdd(name, category);
    setSaving(false);

    if (result === 'empty') {
      setError('Enter an exercise name.');
      return;
    }
    if (result === 'duplicate') {
      setError('That exercise is already in your list.');
      return;
    }
    if (result === 'invalid') {
      setError('Pick a muscle group first.');
      return;
    }

    handleClose();
  };

  if (!expanded) {
    return (
      <Pressable
        onPress={() => setExpanded(true)}
        style={({ pressed }) => [
          s.trigger,
          { borderColor: C.hair },
          pressed && { opacity: 0.6 },
        ]}
        accessibilityRole="button"
        accessibilityLabel={`Add exercise to ${category}`}
      >
        <Ionicons name="add" size={18} color={C.label} />
        <Text style={[s.triggerText, { color: C.label }]}>Add to {category}</Text>
      </Pressable>
    );
  }

  return (
    <View style={[s.form, { backgroundColor: C.track }]}>
      <Text style={[s.formLabel, { color: C.secondary }]}>Add to {category}</Text>
      <View style={s.inputRow}>
        <TextInput
          value={name}
          onChangeText={(value) => {
            setName(value);
            if (error) setError(null);
          }}
          placeholder="Exercise name"
          placeholderTextColor={C.secondary}
          style={[s.input, { color: C.label, backgroundColor: C.raised }]}
          autoCorrect={false}
          autoCapitalize="words"
          returnKeyType="done"
          onSubmitEditing={handleSave}
          autoFocus
        />
        <Pressable
          onPress={handleSave}
          disabled={saving}
          style={({ pressed }) => [
            s.saveBtn,
            { backgroundColor: C.btn },
            pressed && { opacity: 0.9 },
            saving && { opacity: 0.7 },
          ]}
        >
          {saving ? (
            <ActivityIndicator size="small" color={C.btnText} />
          ) : (
            <Ionicons name="checkmark" size={18} color={C.btnText} />
          )}
        </Pressable>
      </View>
      {error ? <Text style={[s.error, { color: C.danger }]}>{error}</Text> : null}
      <Pressable onPress={handleClose} hitSlop={8}>
        <Text style={[s.cancel, { color: C.secondary }]}>Cancel</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 44,
    marginTop: 8,
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: 'dashed',
  },
  triggerText: { fontSize: 15, fontWeight: '600', letterSpacing: -0.2 },
  form: {
    marginTop: 8,
    borderRadius: 16,
    padding: 12,
    gap: 10,
  },
  formLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  inputRow: { flexDirection: 'row', gap: 8 },
  input: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 0,
    fontSize: 17,
  },
  saveBtn: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  error: { fontSize: 12, fontWeight: '600' },
  cancel: { fontSize: 13, fontWeight: '600', alignSelf: 'flex-start' },
});
