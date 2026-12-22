import { useState } from 'react';
import { View } from 'react-native';

import { Button, Notice, Text, TextField } from '@/ui';

import { useApplyCreator } from '../hooks/useApplyCreator';
import { validateCreatorForm, type CreatorFormValues } from '../lib/creatorForm';

const EMPTY: CreatorFormValues = { handle: '', instagram: '', tiktok: '', youtube: '', message: '' };
const MESSAGE_MAX = 1000;

/** « Devenir créateur »: handle, social links and a short message, reviewed by the team. */
export function CreatorApplicationForm() {
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<keyof CreatorFormValues, string>>>({});
  const apply = useApplyCreator();

  const field = (key: keyof CreatorFormValues) => ({
    value: values[key],
    error: errors[key],
    editable: !apply.isPending,
    onChangeText: (text: string) => {
      setValues((current) => ({ ...current, [key]: text }));
      setErrors((current) => ({ ...current, [key]: undefined }));
    },
  });

  const submit = () => {
    const result = validateCreatorForm(values);
    if (!result.ok) return setErrors(result.errors);
    apply.submit(result.input);
  };

  return (
    <View className="gap-5">
      <TextField
        label="Ton handle Seego"
        placeholder="@lea.enroute"
        autoCapitalize="none"
        autoCorrect={false}
        {...field('handle')}
      />
      <View className="gap-3">
        <Text variant="label">Tes réseaux (au moins un)</Text>
        <TextField
          label="Instagram"
          placeholder="https://www.instagram.com/…"
          autoCapitalize="none"
          keyboardType="url"
          {...field('instagram')}
        />
        <TextField
          label="TikTok"
          placeholder="https://www.tiktok.com/@…"
          autoCapitalize="none"
          keyboardType="url"
          {...field('tiktok')}
        />
        <TextField
          label="YouTube"
          placeholder="https://www.youtube.com/@…"
          autoCapitalize="none"
          keyboardType="url"
          {...field('youtube')}
        />
      </View>
      <TextField
        label="Présente-toi"
        placeholder="Ce que tu partages, ta communauté, tes destinations…"
        multiline
        numberOfLines={5}
        maxLength={MESSAGE_MAX}
        counter={`${values.message.length} / ${MESSAGE_MAX}`}
        {...field('message')}
      />
      {apply.error ? <Notice message={apply.error} /> : null}
      <Button label="Envoyer ma candidature" loading={apply.isPending} onPress={submit} />
    </View>
  );
}
