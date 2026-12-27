<script lang="ts">
  import {
    Amount,
    DateSheet,
    OptionSheet,
    Badge,
    Banner,
    Button,
    Card,
    CheckRow,
    DayGrid,
    Field,
    Icon,
    ItemRow,
    Keypad,
    LogoChip,
    MoneyField,
    MonthCell,
    PickerField,
    ProgressBar,
    ScreenHeader,
    SectionTitle,
    Segmented,
    SettingsRow,
    TabBar,
    Toggle,
    Verdict,
  } from '../components';
  import { applyKey } from '../amount-entry';
  import { EUR } from '../../engine';

  interface Props {
    theme: 'light' | 'dark';
    themeName: string;
  }
  let { theme, themeName }: Props = $props();

  // Demo state: the catalogue is interactive so every component can be tried.
  let amount = $state('-1184,50');
  let frequency = $state<'once' | 'monthly' | 'spread'>('once');
  let kind = $state<'recurring' | 'one-off' | 'variable' | 'savings'>('recurring');
  let day = $state(5);
  let notifications = $state(true);
  let lock = $state(false);
  let approved = $state(false);
  let label = $state('Loyer ou crédit');
  let rent = $state(true);
  let water = $state(false);
  let dateOpen = $state(false);
  let optionOpen = $state(false);
  let date = $state('2026-11-20');
  let option = $state<'monthly' | 'yearly'>('monthly');
  let tab = $state<'home' | 'table' | 'simulate' | 'settings'>('home');

  const tabs = [
    { id: 'home' as const, label: 'Accueil', icon: 'home' as const },
    { id: 'table' as const, label: 'Tableau', icon: 'table' as const },
    { id: 'simulate' as const, label: 'Simuler', icon: 'help' as const },
    { id: 'settings' as const, label: 'Réglages', icon: 'sliders' as const },
  ];
</script>

<section class="panel" data-theme={theme} aria-label="Composants, thème {themeName}">
  <h2 class="title">Thème {themeName}</h2>

  <div class="block">
    <SectionTitle>Marque et en-têtes</SectionTitle>
    <div class="row"><LogoChip /><Badge>Novembre 2026</Badge></div>
    <ScreenHeader backLabel="Retour" title="Mon solde">
      {#snippet right()}Étape 6 sur 14{/snippet}
    </ScreenHeader>
    <ProgressBar label="Progression de la configuration, {themeName}" value={6} max={14} />
  </div>

  <div class="block">
    <SectionTitle>Cartes et chiffres</SectionTitle>
    <Card tone="yellow" radius={26} shadow={5} padding="1.25rem 1.25rem 1.125rem">
      <div class="small">Il vous reste</div>
      <div class="hero"><Amount units={246000} currency={EUR} negativeWord="moins" /></div>
      <div class="small">pour vivre jusqu’au salaire du 28 déc.</div>
      <div class="gap"><Badge tone="ok">Aucun mois à risque</Badge></div>
    </Card>
    <Card tone="yellow" radius={26} shadow={5} padding="1.25rem">
      <div class="hero"><Amount units={-28000} currency={EUR} negativeWord="moins" /></div>
      <div class="gap"><Badge tone="risk">Mois à risque</Badge></div>
    </Card>
  </div>

  <div class="block">
    <SectionTitle>Verdicts</SectionTitle>
    <Verdict verdict="yes" title="Oui">
      Il vous resterait <strong>590 €</strong> jusqu’au salaire du 28 déc.
    </Verdict>
    <Verdict verdict="no" title="Non">
      Même sans rien dépenser d’autre, il manquerait <strong>410 €</strong>.
    </Verdict>
  </div>

  <div class="block">
    <SectionTitle>Boutons et choix</SectionTitle>
    <Button>Mettre à jour mon solde</Button>
    <Button variant="secondary" size="md">Puis-je me le permettre ?</Button>
    <Button variant="dashed" size="md">+ Ajouter un autre poste</Button>
    <div class="row">
      <Button variant="link">Voir le détail ›</Button><Button variant="chip" size="sm">
        Étaler l’achat
      </Button>
    </div>
    <Segmented
      label="Fréquence de la dépense ({themeName})"
      bind:value={frequency}
      options={[
        { value: 'once', label: 'Une fois' },
        { value: 'monthly', label: 'Chaque mois' },
        { value: 'spread', label: 'Étalé' },
      ]}
    />
    <Segmented
      label="Type de poste ({themeName})"
      bind:value={kind}
      options={[
        { value: 'recurring', label: 'Récurrent' },
        { value: 'one-off', label: 'Ponctuel' },
        { value: 'savings', label: 'Épargne' },
      ]}
    />
    <Card padding="0 0.875rem" radius={16} shadow={0}>
      <Toggle label="Rappel mensuel" bind:checked={notifications} />
    </Card>
    <Card padding="0 0.875rem" radius={16} shadow={0}>
      <Toggle label="Verrouillage" bind:checked={lock} />
    </Card>
    <Card padding="0 0.875rem" radius={16} shadow={0}>
      <Toggle
        controlled
        label="Mode contrôlé"
        checked={approved}
        onchange={(on) => (approved = on)}
      />
    </Card>
  </div>

  <div class="block">
    <SectionTitle>Champs</SectionTitle>
    <MoneyField label="Solde actuel" bind:value={amount} currencySymbol="€" keypad />
    <Keypad
      minusLabel="Signe moins"
      backspaceLabel="Effacer"
      decimalLabel="Virgule"
      onpress={(k) => (amount = applyKey(amount, k))}
    />
    <div class="two">
      <Field label="Libellé" bind:value={label} />
      <PickerField label="Catégorie" value="Logement" />
    </div>
    <div class="two">
      <Field label="Montant" value="800" suffix="€" size="lg" inputmode="decimal" />
      <PickerField label="Fin" value="Sans fin" empty />
    </div>
    <MoneyField label="Montant (formulaire)" value="600" currencySymbol="€" variant="compact" />
    <DayGrid label="Jour du mois ({themeName})" bind:value={day} />
  </div>

  <div class="block">
    <SectionTitle>Listes</SectionTitle>
    <Card radius={22} padding="0">
      <CheckRow first label="Loyer ou crédit" detail="800 € · le 5" bind:checked={rent} />
      <CheckRow label="Eau" detail="À renseigner" muted bind:checked={water} />
    </Card>
    <Card radius={22} padding="0">
      <ItemRow first label="Loyer ou crédit" sub="le 5" sharedLabel="Partagé">
        {#snippet amount()}<Amount units={-80000} currency={EUR} negativeWord="moins" />{/snippet}
      </ItemRow>
      <ItemRow label="Électricité" sub="le 10">
        {#snippet amount()}<Amount units={-9000} currency={EUR} negativeWord="moins" />{/snippet}
      </ItemRow>
    </Card>
    <Card radius={20} padding="0">
      <SettingsRow first label="Solde minimum de sécurité" value="0 €" />
      <SettingsRow label="Jour de début de mois" value="Le 1" />
    </Card>
    <div class="cells">
      <MonthCell status="planned" statusLabel="Prévu">
        <Amount units={-80000} currency={EUR} negativeWord="moins" />
      </MonthCell>
      <MonthCell status="actual" statusLabel="Réel">
        <Amount units={-9000} currency={EUR} negativeWord="moins" />
      </MonthCell>
      <MonthCell status="closed" statusLabel="Clôturé" negative>
        <Amount units={-28000} currency={EUR} negativeWord="moins" />
        <Icon name="lock" size={14} />
      </MonthCell>
    </div>
  </div>

  <div class="block">
    <SectionTitle>Feuilles</SectionTitle>
    <PickerField label="Date" value={date} onclick={() => (dateOpen = true)} />
    <PickerField
      label="Périodicité"
      value={option === 'monthly' ? 'Mensuelle' : 'Annuelle'}
      onclick={() => (optionOpen = true)}
    />
    <DateSheet
      open={dateOpen}
      title="Choisir une date ({themeName})"
      closeLabel="Fermer"
      value={date}
      previousMonthLabel="Mois précédent"
      nextMonthLabel="Mois suivant"
      clearLabel="Sans fin"
      onselect={(d) => {
        date = d;
        dateOpen = false;
      }}
      onclear={() => {
        dateOpen = false;
      }}
      onclose={() => (dateOpen = false)}
    />
    <OptionSheet
      open={optionOpen}
      title="Périodicité ({themeName})"
      closeLabel="Fermer"
      options={[
        { value: 'monthly', label: 'Mensuelle' },
        { value: 'yearly', label: 'Annuelle' },
      ]}
      value={option}
      onselect={(v) => {
        option = v;
        optionOpen = false;
      }}
      onclose={() => (optionOpen = false)}
    />
  </div>

  <div class="block">
    <SectionTitle>Bandeaux</SectionTitle>
    <Banner tone="warning" actionLabel="Mettre à jour">
      Dernier solde il y a 41 jours : mettez-le à jour.
    </Banner>
    <Banner actionLabel="Sauvegarder">Dernière sauvegarde il y a 34 jours.</Banner>
    <Banner tone="warning" icon>Votre mois commence le 1 mais votre salaire arrive le 28.</Banner>
  </div>

  <div class="block">
    <SectionTitle>Navigation</SectionTitle>
    <TabBar
      label="Navigation principale ({themeName})"
      {tabs}
      current={tab}
      onselect={(id) => (tab = id)}
    />
  </div>
</section>

<style>
  .panel {
    background: var(--bg);
    color: var(--ink);
    padding: 1.25rem 1.125rem 2rem;
    display: flex;
    flex-direction: column;
    gap: 1.5rem;
    font-family: var(--font-body);
    font-variant-numeric: tabular-nums;
  }
  .title {
    margin: 0;
    font-size: 1.5rem;
    letter-spacing: -0.02em;
  }
  .block {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }
  .two {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.75rem;
  }
  .cells {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .small {
    font-size: 0.9375rem;
    font-weight: 500;
  }
  .hero {
    font-size: 3.75rem;
    font-weight: 700;
    line-height: 1.02;
    letter-spacing: -0.03em;
  }
  .gap {
    margin-top: 0.75rem;
  }
</style>
