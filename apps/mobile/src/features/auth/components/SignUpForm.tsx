import { useRef } from 'react';
import { View, type TextInputInstance } from 'react-native';

import { track } from '@/lib/analytics';
import { authClient } from '@/lib/auth-client';
import { Button, Notice, TextField } from '@/ui';
import { EnvelopeIcon, LockSimpleIcon, UserCircleIcon } from '@/ui/icons';

import { useAuthForm } from '../hooks/useAuthForm';
import { useEmailVerification } from '../hooks/useEmailVerification';
import { signUpSchema } from '../lib/validation';
import { TermsConsent } from './TermsConsent';
import { VerifyEmailSheet } from './VerifyEmailSheet';

export function SignUpForm() {
  const emailRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);
  const form = useAuthForm({
    schema: signUpSchema,
    initialValues: { name: '', email: '', password: '', acceptTerms: false },
    // The CGU checkbox is checked by the form only: Better Auth gets the account fields.
    request: ({ name, email, password }) => authClient.signUp.email({ name, email, password }),
    // No session yet: the API has e-mailed a code that must be confirmed before signing in.
    onSuccess: ({ email, password }) => {
      track('signup_completed', { method: 'email' });
      verification.open({ email, password });
    },
  });
  const verification = useEmailVerification({ onSignInFailed: form.setFormError });

  return (
    <View className="flex-1 gap-5">
      <TextField
        label="Prénom"
        icon={UserCircleIcon}
        placeholder="Léa"
        value={form.values.name}
        onChangeText={(value) => form.setField('name', value)}
        error={form.fieldErrors.name}
        editable={!form.isSubmitting}
        autoCapitalize="words"
        autoComplete="given-name"
        textContentType="givenName"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => emailRef.current?.focus()}
      />
      <TextField
        ref={emailRef}
        label="Email"
        icon={EnvelopeIcon}
        placeholder="lea@exemple.fr"
        value={form.values.email}
        onChangeText={(value) => form.setField('email', value)}
        error={form.fieldErrors.email}
        editable={!form.isSubmitting}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => passwordRef.current?.focus()}
      />
      <TextField
        ref={passwordRef}
        label="Mot de passe"
        icon={LockSimpleIcon}
        placeholder="8 caractères minimum"
        value={form.values.password}
        onChangeText={(value) => form.setField('password', value)}
        error={form.fieldErrors.password}
        editable={!form.isSubmitting}
        secureTextEntry
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={form.submit}
      />

      <TermsConsent
        checked={form.values.acceptTerms}
        onChange={(value) => form.setField('acceptTerms', value)}
        error={form.fieldErrors.acceptTerms}
        disabled={form.isSubmitting}
      />

      {form.formError && <Notice message={form.formError} />}

      <Button
        label="Créer mon compte"
        variant="cta"
        loading={form.isSubmitting}
        onPress={form.submit}
        // Pinned to the bottom of the screen when the form leaves room.
        className="mt-auto"
      />

      <VerifyEmailSheet verification={verification} />
    </View>
  );
}
