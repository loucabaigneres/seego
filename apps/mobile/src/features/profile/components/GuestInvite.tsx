import { router } from 'expo-router';
import { View, type ViewStyle } from 'react-native';

import { colors } from '@seego/ui';
import { PrivacyPolicyLink } from '@/features/profile/components/PrivacyPolicyLink';
import { Button, cn, Text } from '@/ui';
import {
  CompassIcon,
  MapTrifoldIcon,
  SuitcaseRollingIcon,
  UserIcon,
  type AppIcon,
} from '@/ui/icons';

interface Postcard {
  icon: AppIcon;
  card: string;
  iconColor: string;
  style: ViewStyle;
}

/** Three postcards fanned out, the front one last: a hint of the trips an account keeps. */
const POSTCARDS: Postcard[] = [
  {
    icon: CompassIcon,
    card: 'bg-accent',
    iconColor: colors.brand,
    style: { left: '6%', top: 18, transform: [{ rotate: '-9deg' }] },
  },
  {
    icon: SuitcaseRollingIcon,
    card: 'bg-success',
    iconColor: colors.ink.inverse,
    style: { left: '56%', top: 22, transform: [{ rotate: '8deg' }] },
  },
  {
    icon: MapTrifoldIcon,
    card: 'border border-line bg-background',
    iconColor: colors.brand,
    style: { left: '31%', top: 0, transform: [{ rotate: '-2deg' }] },
  },
];

function Postcards() {
  return (
    <View aria-hidden className="h-56">
      {POSTCARDS.map(({ icon: Icon, card, iconColor, style }) => (
        <View
          key={card}
          className={cn('absolute h-48 w-[38%] items-center justify-center rounded-lg', card)}
          style={style}
        >
          <Icon size={40} color={iconColor} />
        </View>
      ))}
    </View>
  );
}

/** A blank profile sketch: what the Profile tab fills in once signed in. */
function ProfileSketch() {
  return (
    <View aria-hidden className="h-56 justify-center gap-6 px-6">
      <View className="flex-row items-center gap-4">
        <View className="h-20 w-20 items-center justify-center rounded-full bg-accent">
          <UserIcon size={36} color={colors.brand} />
        </View>
        <View className="flex-1 gap-2.5">
          <View className="h-4 w-3/4 rounded-full bg-line" />
          <View className="h-3 w-1/2 rounded-full bg-line" />
        </View>
      </View>
      <View className="flex-row gap-3">
        <View className="h-20 flex-1 rounded-card bg-surface" />
        <View className="h-20 flex-1 rounded-card bg-surface" />
      </View>
    </View>
  );
}

const VARIANTS = {
  trips: {
    pageTitle: 'Voyages',
    overline: 'Mes voyages',
    title: 'Retrouve tous tes voyages ici',
    body: 'Connecte-toi pour garder tes itinéraires, organiser un voyage à plusieurs ou rejoindre celui de tes amis avec un code.',
    Visual: Postcards,
  },
  profile: {
    pageTitle: 'Profil',
    overline: 'Ton profil',
    title: 'Ton espace Seego',
    body: 'Crée ton compte pour sauvegarder tes inspirations Instagram et TikTok, suivre tes voyages et gérer tes réglages.',
    Visual: ProfileSketch,
  },
};

/** Signed-out Trips and Profile tabs: what an account brings on that tab, then sign in or sign up. */
export function GuestInvite({ variant }: { variant: keyof typeof VARIANTS }) {
  const { pageTitle, overline, title, body, Visual } = VARIANTS[variant];
  return (
    <View className="flex-1 gap-8">
      <Text variant="title" role="heading" className="text-[36px] leading-[38px]">
        {pageTitle}
      </Text>

      <View className="flex-1 justify-center gap-10">
        <Visual />
        <View className="gap-3">
          <Text variant="overline">{overline}</Text>
          <Text variant="title" role="heading" className="text-[30px] leading-[32px]">
            {title}
          </Text>
          <Text tone="muted">{body}</Text>
        </View>
      </View>

      <View className="gap-2.5">
        <Button label="Se connecter" variant="cta" onPress={() => router.push('/auth/sign-in')} />
        <Button
          label="Créer un compte"
          variant="outline"
          onPress={() => router.push('/auth/sign-up')}
        />
        <PrivacyPolicyLink />
      </View>
    </View>
  );
}
