import { useState } from 'react';
import { Switch, View } from 'react-native';

import { colors } from '@seego/ui';
import { Badge, Button, IconButton, Sheet, Text, TextField } from '@/ui';
import { LinkSimpleIcon, XIcon } from '@/ui/icons';

import {
  LINK_LABELS,
  MAX_LINKS_PER_STOP,
  parseLink,
  shortUrl,
  type StopLink,
} from '../lib/stopLinks';

/** Links of a stop: pasted, their type recognised, marked when they are affiliated. */
export function StopLinks({
  links,
  onChange,
  onRemove,
}: {
  links: StopLink[];
  onChange: (links: StopLink[]) => void;
  onRemove: (url: string) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <View className="gap-3">
      <View className="gap-1">
        <Text variant="label">Liens utiles (facultatif)</Text>
        <Text variant="caption">
          Google Maps, Booking, réservation, site du lieu. Seego reconnaît le type, et tes liens
          affiliés restent les tiens.
        </Text>
      </View>

      {links.map((link) => (
        <View key={link.url} className="gap-2 rounded-field bg-surface py-2 pl-4 pr-1">
          <View className="flex-row items-center gap-2">
            <View className="flex-1 gap-1">
              <View className="flex-row flex-wrap items-center gap-2">
                <Text variant="label">{LINK_LABELS[link.type]}</Text>
                {link.isAffiliate && <Badge label="Lien affilié" tone="success" />}
              </View>
              <Text variant="caption" numberOfLines={1}>
                {shortUrl(link.url)}
              </Text>
            </View>
            <IconButton
              label={`Retirer le lien ${LINK_LABELS[link.type]}`}
              icon={XIcon}
              onPress={() => onRemove(link.url)}
            />
          </View>
          <View className="flex-row items-center justify-between gap-3 pr-3">
            <Text variant="caption" className="flex-1">
              Ce lien me rapporte une commission
            </Text>
            <Switch
              aria-label={`Lien affilié : ${LINK_LABELS[link.type]}`}
              value={link.isAffiliate}
              onValueChange={(isAffiliate) =>
                onChange(links.map((l) => (l.url === link.url ? { ...l, isAffiliate } : l)))
              }
              trackColor={{ true: colors.brand, false: colors.line.strong }}
              thumbColor={colors.background}
            />
          </View>
        </View>
      ))}

      {links.length < MAX_LINKS_PER_STOP && (
        <Button
          label="Ajouter un lien"
          variant="outline"
          icon={LinkSimpleIcon}
          onPress={() => setIsOpen(true)}
        />
      )}
      <Text variant="caption">Les liens affiliés sont signalés aux voyageurs.</Text>

      <Sheet visible={isOpen} onClose={() => setIsOpen(false)} title="Ajouter un lien">
        <LinkForm
          links={links}
          onAdd={(link) => {
            onChange([...links, link]);
            setIsOpen(false);
          }}
        />
      </Sheet>
    </View>
  );
}

function LinkForm({ links, onAdd }: { links: StopLink[]; onAdd: (link: StopLink) => void }) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();

  const add = () => {
    const link = parseLink(text);
    if (!link) return setError('Ce lien n’est pas valide. Colle l’adresse complète de la page.');
    if (links.some(({ url }) => url === link.url)) return setError('Ce lien est déjà ajouté.');
    onAdd(link);
  };

  return (
    <View className="gap-4">
      <TextField
        label="Lien"
        placeholder="https://"
        value={text}
        error={error}
        onChangeText={(next) => {
          setText(next);
          setError(undefined);
        }}
        autoFocus
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        returnKeyType="done"
        onSubmitEditing={add}
      />
      <Button label="Ajouter" disabled={!text.trim()} onPress={add} />
    </View>
  );
}
