import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import Animated, { FadeInLeft, FadeInRight, LayoutAnimationConfig } from 'react-native-reanimated';

import { isDestinationPending } from '@/domain/group';
import { plannedCount, tripCoverImage } from '@/domain/trip';
import { tripDisplayTitle } from '@/domain/trip-summary';
import { GroupDestination } from '@/features/group-trip/components/GroupDestination';
import { GroupTripCard } from '@/features/group-trip/components/GroupTripCard';
import { useGroupTrip } from '@/features/group-trip/hooks/useGroupTrip';
import { DayTimeline } from '@/features/trip/components/DayTimeline';
import { EditPlanningBar } from '@/features/trip/components/EditPlanningBar';
import { GenerateItineraryCard } from '@/features/trip/components/GenerateItineraryCard';
import { ItineraryToolbar } from '@/features/trip/components/ItineraryToolbar';
import { MoveToDaySheet } from '@/features/trip/components/MoveToDaySheet';
import { PdfActionsSheet } from '@/features/trip/components/PdfActionsSheet';
import { PlaceActionsSheet } from '@/features/trip/components/PlaceActionsSheet';
import { PlaceDetailsSheet } from '@/features/trip/components/PlaceDetailsSheet';
import { PlanningEditHeader } from '@/features/trip/components/PlanningEditHeader';
import { RenameTripSheet } from '@/features/trip/components/RenameTripSheet';
import { ReplacePlaceSheet } from '@/features/trip/components/ReplacePlaceSheet';
import { SaveTripCard } from '@/features/trip/components/SaveTripCard';
import { TripHero } from '@/features/trip/components/TripHero';
import { TripMap } from '@/features/trip/components/TripMap';
import { useTrip } from '@/features/trip/hooks/useTrip';
import { EmptyState, ErrorState, LoadingState, Notice, Screen } from '@/ui';
import { SuitcaseRollingIcon } from '@/ui/icons';

export default function TripScreen() {
  const { tripId } = useLocalSearchParams<{ tripId?: string }>();
  if (!tripId) return <Redirect href="/" />;
  return <TripPage tripId={tripId} />;
}

function TripPage({ tripId }: { tripId: string }) {
  const {
    isLoading,
    notFound,
    loadFailed,
    retry,
    trip,
    days,
    pdf,
    save,
    rename,
    selection,
    itineraryView,
    edit,
    replace,
    quickMove,
    placeActions,
    placeDetails,
    isGenerated,
    generate,
  } = useTrip(tripId);
  const group = useGroupTrip(tripId, trip);
  const showMap = isGenerated && itineraryView.view === 'map';
  const coverImage = tripCoverImage(days.itinerary, days.likedPlaces);

  if (!trip) {
    return (
      <Screen>
        {isLoading ? (
          <LoadingState label="Chargement de ton voyage…" />
        ) : notFound || !loadFailed ? (
          <EmptyState
            icon={SuitcaseRollingIcon}
            title="Voyage introuvable"
            description="Ce lien ne mène à aucun voyage."
            action={{ label: 'Retour à l’accueil', onPress: () => router.replace('/') }}
          />
        ) : (
          <ErrorState title="Impossible de charger ton voyage" onRetry={retry} />
        )}
      </Screen>
    );
  }

  if (trip.isGroup && isDestinationPending(trip.destination)) {
    return <GroupDestination trip={trip} group={group} />;
  }

  return (
    <>
      <Screen
        scroll
        contentClassName="gap-4"
        // Child 2 is the toolbar (after the hero and the save card): the day picker stays
        // reachable on long days. Keep both rendered (even empty) so the index holds.
        stickyHeaderIndices={isGenerated ? [2] : undefined}
        scrollRef={selection.scrollRef}
        onScroll={selection.onScroll}
        // The map takes the drags; switching back to the itinerary gives them to the page again.
        scrollEnabled={!showMap}
        // The map runs under the home indicator, down to the bottom of the screen.
        edges={showMap ? ['top'] : undefined}
        footer={
          edit.isEditing && (
            <EditPlanningBar
              isSaving={edit.isSaving}
              isDirty={edit.isDirty}
              errorMessage={edit.errorMessage}
              onCancel={edit.cancel}
              onSave={edit.save}
            />
          )
        }
      >
        <TripHero
          trip={trip}
          coverImage={coverImage}
          plannedCount={plannedCount(days.itinerary)}
          onRename={rename.canRename && !edit.isEditing ? rename.open : undefined}
          participants={
            group.state === 'active' && !edit.isEditing
              ? { count: group.members.list.length, onPress: group.openParticipants }
              : undefined
          }
          pdf={
            isGenerated && !edit.isEditing
              ? { onExport: pdf.choose, isExporting: pdf.isExporting }
              : undefined
          }
        />
        {/* Its bottom is where the sticky day picker starts. One child, so the toolbar stays child 2. */}
        <View onLayout={selection.onHeroLayout} className="gap-4">
          {pdf.errorMessage && <Notice message={pdf.errorMessage} />}
          {pdf.savedMessage && <Notice tone="success" message={pdf.savedMessage} />}
          {quickMove.errorMessage && <Notice message={quickMove.errorMessage} />}
          {/* Before generation, saving comes after the planning, under "Générer". */}
          {isGenerated && !edit.isEditing && <SaveTripCard save={save} />}
          {!edit.isEditing && <GroupTripCard group={group} />}
        </View>

        {isGenerated && (
          <ItineraryToolbar
            // Leaving edit mode while scrolled changes the height above the sticky toolbar, and iOS
            // then keeps it stuck mid-screen: a new key makes the ScrollView measure it again.
            key={edit.isEditing ? 'editing' : 'viewing'}
            days={edit.draft ?? days.itinerary}
            stepCounts={edit.isEditing}
            selectedId={selection.selectedId}
            onSelect={selection.select}
            view={itineraryView.view}
            onViewChange={itineraryView.setView}
            onLayout={itineraryView.onToolbarLayout}
            canSwitchView={!edit.isEditing}
          />
        )}
        {edit.isEditing && <PlanningEditHeader tripTitle={tripDisplayTitle(trip)} />}
        {showMap ? (
          <TripMap days={selection.shownDays} height={itineraryView.mapHeight} />
        ) : isGenerated ? (
          // No slide on first display: only a pick in the day picker animates.
          <LayoutAnimationConfig skipEntering>
            <Animated.View
              key={selection.selectedId}
              entering={(selection.direction === 'forward' ? FadeInRight : FadeInLeft).duration(
                220,
              )}
              className="gap-10"
            >
              {selection.shownDays.map((day, index) => (
                <DayTimeline
                  key={day.id}
                  day={day}
                  edit={
                    edit.draft
                      ? {
                          day: edit.editDay(day.id),
                          canChangeDay: edit.draft.length > 1,
                          changedIds: edit.changedIds,
                        }
                      : undefined
                  }
                  onEditPlace={
                    edit.isEditing
                      ? undefined
                      : (activity, step) => placeActions.open(day, activity, step)
                  }
                  onOpenPlace={
                    edit.isEditing
                      ? undefined
                      : (activity, step) => placeDetails.open(day, activity, step)
                  }
                  onAdd={edit.isEditing ? undefined : () => replace.openAdd(day)}
                  // Edits cover the whole planning: one "Modifier", on the first day shown.
                  onEdit={!edit.isEditing && index === 0 ? edit.start : undefined}
                />
              ))}
            </Animated.View>
          </LayoutAnimationConfig>
        ) : (
          <View className="gap-2.5">
            <GenerateItineraryCard
              likedPlaces={days.likedPlaces?.activities ?? []}
              isPending={generate.isPending}
              failed={generate.failed}
              onGenerate={generate.run}
              onPickPlaces={() => router.push({ pathname: '/discovery', params: { tripId } })}
            />
            <SaveTripCard save={save} />
          </View>
        )}
      </Screen>

      <PlaceDetailsSheet details={placeDetails} />
      <PlaceActionsSheet actions={placeActions} />
      <ReplacePlaceSheet replace={replace} />
      <RenameTripSheet rename={rename} />
      <PdfActionsSheet
        visible={pdf.isChoosing}
        trip={trip}
        coverImage={coverImage}
        onPick={pdf.run}
        onClose={pdf.dismiss}
        onDismiss={pdf.dismissed}
      />
      {/* One sheet for both moves: from the edit mode, or "Déplacer" on a place outside it. */}
      <MoveToDaySheet
        targets={edit.moveTargets ?? quickMove.targets}
        subtitle={edit.moveTargets ? edit.movingLabel : quickMove.label}
        onPick={edit.moveTargets ? edit.moveTo : quickMove.moveTo}
        onClose={edit.moveTargets ? edit.closeMoveToDay : quickMove.close}
      />
    </>
  );
}
