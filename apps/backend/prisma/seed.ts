import { PrismaClient } from "@prisma/client";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import path from "path";

const dbPath = path.resolve(process.cwd(), "dev.db");
const dbUrl = `file:${dbPath}`;

const adapter = new PrismaLibSql({ url: dbUrl });
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log("Cleaning old test decks...");

  // Delete old seeded decks if they exist
  const oldDecks = await prisma.deck.findMany({
    where: {
      title: {
        in: [
          "JavaScript Fundamentals",
          "World Geography",
          "NEET Biology – NCERT High-Yield",
          "NEET Chemistry – NCERT High-Yield",
        ],
      },
    },
  });
  for (const d of oldDecks) {
    await prisma.card.deleteMany({ where: { deckId: d.id } });
    await prisma.deck.delete({ where: { id: d.id } });
  }

  console.log("Seeding NEET decks (Anki-style, NCERT-based)...\n");

  // ═══════════════════════════════════════════════════════════════════
  // DECK 1 — NEET Biology (NCERT High-Yield)
  // Anki principles: atomic cards, one fact per card, active recall Qs
  // ═══════════════════════════════════════════════════════════════════
  const bioDeck = await prisma.deck.create({
    data: {
      title: "NEET Biology – NCERT High-Yield",
      description:
        "25 Anki-style flashcards covering the most frequently tested NCERT Biology topics for NEET — cell biology, genetics, ecology, human physiology, and plant biology.",
      isPublicCatalog: true,
      cards: {
        create: [
          // ── Cell Biology ──
          {
            front: "Which organelle is called the 'powerhouse of the cell' and why?",
            back: "Mitochondria — they produce ATP through oxidative phosphorylation during aerobic respiration.",
          },
          {
            front: "What is the function of ribosomes?",
            back: "Ribosomes are the sites of protein synthesis. They translate mRNA into polypeptide chains.",
          },
          {
            front: "Differentiate between rough ER and smooth ER.",
            back: "Rough ER has ribosomes on its surface and is involved in protein synthesis & modification. Smooth ER lacks ribosomes and is involved in lipid synthesis & detoxification.",
          },
          {
            front: "What is the fluid mosaic model of the plasma membrane?",
            back: "Proposed by Singer & Nicolson (1972). The membrane is a lipid bilayer with proteins floating in it like a mosaic. It is fluid because lipids and proteins can move laterally.",
          },
          {
            front: "What are the stages of mitosis in order?",
            back: "Prophase → Metaphase → Anaphase → Telophase (PMAT). Mnemonic: 'Please Make Another Taco.'",
          },

          // ── Genetics & Molecular Biology ──
          {
            front: "State Mendel's Law of Segregation.",
            back: "During gamete formation, the two alleles of a gene segregate from each other so that each gamete carries only one allele for each trait.",
          },
          {
            front: "What is the central dogma of molecular biology?",
            back: "DNA → (transcription) → mRNA → (translation) → Protein. Proposed by Francis Crick.",
          },
          {
            front: "What is a codon? How many codons code for amino acids?",
            back: "A codon is a triplet of nucleotides on mRNA that codes for a specific amino acid. 61 codons code for amino acids; 3 are stop codons (UAA, UAG, UGA).",
          },
          {
            front: "Name the enzyme that unwinds DNA during replication.",
            back: "Helicase. It breaks the hydrogen bonds between complementary base pairs to separate the two strands.",
          },
          {
            front: "What is crossing over and when does it occur?",
            back: "Crossing over is the exchange of genetic material between non-sister chromatids of homologous chromosomes. It occurs during Pachytene stage of Prophase I of meiosis.",
          },

          // ── Human Physiology ──
          {
            front: "What is the cardiac cycle? What is its duration?",
            back: "The cardiac cycle is the sequence of contraction (systole) and relaxation (diastole) of the heart. Duration ≈ 0.8 seconds at 72 beats/min.",
          },
          {
            front: "Name the hormone secreted by the beta cells of the Islets of Langerhans.",
            back: "Insulin. It lowers blood glucose levels by promoting glucose uptake into cells and glycogen synthesis.",
          },
          {
            front: "What is the role of haemoglobin in oxygen transport?",
            back: "Haemoglobin binds O₂ in the lungs to form oxyhaemoglobin (HbO₂) and releases it in tissues where pO₂ is low. Each Hb molecule can carry 4 O₂ molecules.",
          },
          {
            front: "What is the function of nephrons?",
            back: "Nephrons are the structural and functional units of the kidney. They filter blood, reabsorb useful substances, and secrete waste to form urine.",
          },
          {
            front: "What is the difference between sympathetic and parasympathetic nervous system?",
            back: "Sympathetic: 'fight or flight' — increases heart rate, dilates pupils. Parasympathetic: 'rest and digest' — decreases heart rate, stimulates digestion.",
          },

          // ── Plant Biology ──
          {
            front: "Write the overall equation of photosynthesis.",
            back: "6CO₂ + 12H₂O → (light energy) → C₆H₁₂O₆ + 6O₂ + 6H₂O",
          },
          {
            front: "What are the two stages of photosynthesis?",
            back: "1) Light reactions (in thylakoid membranes) — produce ATP & NADPH. 2) Dark reactions / Calvin cycle (in stroma) — fix CO₂ into glucose.",
          },
          {
            front: "What is transpiration and what is its significance?",
            back: "Transpiration is the loss of water vapour from aerial parts of the plant (mainly stomata). It creates a suction pull for water absorption and helps in cooling the plant.",
          },
          {
            front: "Name the plant hormone responsible for apical dominance.",
            back: "Auxin (IAA — Indole-3-Acetic Acid). It is produced at the shoot tip and inhibits the growth of lateral buds.",
          },
          {
            front: "What is the difference between C3 and C4 plants?",
            back: "C3 plants fix CO₂ into a 3-carbon compound (3-PGA) via RuBisCO; show photorespiration. C4 plants first fix CO₂ into a 4-carbon compound (OAA) via PEP carboxylase; no photorespiration. E.g., C3: Rice, Wheat. C4: Maize, Sugarcane.",
          },

          // ── Ecology & Evolution ──
          {
            front: "Define an ecosystem. Name its two components.",
            back: "An ecosystem is a functional unit of nature where living organisms interact with each other and their physical environment. Two components: Biotic (living) and Abiotic (non-living).",
          },
          {
            front: "What is ecological succession?",
            back: "Ecological succession is the gradual and predictable change in species composition of an area over time. Primary succession starts on bare land; secondary succession starts where a community has been disturbed.",
          },
          {
            front: "State the 10% law of energy transfer.",
            back: "Proposed by Lindeman. Only 10% of energy is transferred from one trophic level to the next; the rest is lost as heat through respiration.",
          },
          {
            front: "What is natural selection? Who proposed it?",
            back: "Natural selection was proposed by Charles Darwin. Organisms with favourable variations are better adapted to their environment, survive longer, and reproduce more — 'survival of the fittest.'",
          },
          {
            front: "What is biodiversity? Name its three levels.",
            back: "Biodiversity is the variety of life forms on Earth. Three levels: 1) Genetic diversity (within a species), 2) Species diversity (between species), 3) Ecosystem diversity (between ecosystems).",
          },
        ],
      },
    },
  });

  console.log(`✔  Created deck "${bioDeck.title}" with 25 cards (id: ${bioDeck.id})`);

  // ═══════════════════════════════════════════════════════════════════
  // DECK 2 — NEET Chemistry (NCERT High-Yield)
  // Anki principles: atomic cards, one fact per card, active recall Qs
  // ═══════════════════════════════════════════════════════════════════
  const chemDeck = await prisma.deck.create({
    data: {
      title: "NEET Chemistry – NCERT High-Yield",
      description:
        "25 Anki-style flashcards covering high-yield NCERT Chemistry topics for NEET — organic reactions, periodic table trends, chemical bonding, thermodynamics, and coordination compounds.",
      isPublicCatalog: true,
      cards: {
        create: [
          // ── Organic Chemistry ──
          {
            front: "What is Markownikoff's rule?",
            back: "In the addition of HX to an unsymmetrical alkene, the hydrogen atom adds to the carbon with the greater number of hydrogen atoms (the less substituted carbon).",
          },
          {
            front: "What is the Wurtz reaction?",
            back: "2R–X + 2Na → (dry ether) → R–R + 2NaX. It is used to prepare higher alkanes by coupling two alkyl halides using sodium metal.",
          },
          {
            front: "Give the IUPAC name of CH₃–CO–CH₃.",
            back: "Propan-2-one (common name: Acetone).",
          },
          {
            front: "What is the difference between SN1 and SN2 reactions?",
            back: "SN1: two-step, carbocation intermediate, racemisation, favoured by 3° substrates. SN2: one-step (concerted), backside attack, inversion of configuration, favoured by 1° substrates.",
          },
          {
            front: "What is an aldol condensation?",
            back: "Two molecules of an aldehyde (with α-hydrogen) react in the presence of a dilute base to form β-hydroxy aldehyde (aldol), which on heating loses water to give α,β-unsaturated aldehyde.",
          },
          {
            front: "What is Cannizzaro reaction?",
            back: "Aldehydes with no α-hydrogen undergo self-oxidation and reduction (disproportionation) in the presence of conc. NaOH. One molecule is oxidised to a carboxylate salt and the other is reduced to an alcohol.",
          },
          {
            front: "What is the Lucas test? What does it distinguish?",
            back: "Lucas test distinguishes 1°, 2°, and 3° alcohols using Lucas reagent (conc. HCl + anhydrous ZnCl₂). 3° alcohol → immediate turbidity; 2° → turbidity in 5 min; 1° → no turbidity at room temp.",
          },
          {
            front: "What is Friedel-Crafts alkylation?",
            back: "Benzene reacts with an alkyl halide (R–X) in the presence of anhydrous AlCl₃ (Lewis acid catalyst) to form an alkylbenzene. C₆H₆ + R–Cl → (AlCl₃) → C₆H₅–R + HCl.",
          },

          // ── Periodic Table & Chemical Bonding ──
          {
            front: "What is the trend of electronegativity across a period and down a group?",
            back: "Electronegativity increases across a period (left to right) due to increasing nuclear charge. It decreases down a group due to increasing atomic size and shielding effect.",
          },
          {
            front: "What is hybridisation? Give the hybridisation of CH₄, C₂H₄, and C₂H₂.",
            back: "Hybridisation is the mixing of atomic orbitals to form new hybrid orbitals. CH₄ → sp³ (tetrahedral, 109.5°). C₂H₄ → sp² (trigonal planar, 120°). C₂H₂ → sp (linear, 180°).",
          },
          {
            front: "What is the VSEPR theory?",
            back: "Valence Shell Electron Pair Repulsion theory: the shape of a molecule is determined by the number of bonding and lone pairs around the central atom, which arrange to minimise repulsion.",
          },
          {
            front: "Define electron affinity. What is its trend in the periodic table?",
            back: "Electron affinity is the energy released when an electron is added to a neutral gaseous atom. It generally increases across a period and decreases down a group. Chlorine has the highest electron affinity.",
          },
          {
            front: "What is the difference between ionic and covalent bonds?",
            back: "Ionic bond: transfer of electrons from a metal to a non-metal (e.g., NaCl). Covalent bond: sharing of electrons between two non-metals (e.g., H₂O). Ionic compounds have high melting points; covalent compounds have low melting points.",
          },

          // ── Physical Chemistry ──
          {
            front: "State Hess's Law of constant heat summation.",
            back: "The total enthalpy change for a reaction is the same regardless of whether it occurs in one step or multiple steps, as long as initial and final conditions are the same.",
          },
          {
            front: "What is Le Chatelier's Principle?",
            back: "If a system at equilibrium is disturbed by a change in concentration, temperature, or pressure, the system shifts in the direction that tends to counteract the disturbance and re-establish equilibrium.",
          },
          {
            front: "Define pH. What is the pH of pure water at 25°C?",
            back: "pH = −log₁₀[H⁺]. Pure water at 25°C has pH = 7 (neutral). pH < 7 is acidic; pH > 7 is basic.",
          },
          {
            front: "What is the ideal gas equation?",
            back: "PV = nRT. P = pressure, V = volume, n = moles, R = universal gas constant (8.314 J mol⁻¹ K⁻¹), T = temperature in Kelvin.",
          },
          {
            front: "What is Raoult's Law?",
            back: "The partial vapour pressure of a volatile component in an ideal solution is directly proportional to its mole fraction. P_A = x_A × P°_A.",
          },
          {
            front: "Define molarity and molality.",
            back: "Molarity (M) = moles of solute / litres of solution. Molality (m) = moles of solute / kg of solvent. Molality is temperature-independent; molarity is not.",
          },

          // ── Inorganic Chemistry & Coordination Compounds ──
          {
            front: "What is the coordination number? Give an example.",
            back: "Coordination number is the number of ligand donor atoms directly bonded to the central metal ion. E.g., in [Co(NH₃)₆]³⁺, coordination number = 6.",
          },
          {
            front: "What are ligands? Classify them as monodentate and bidentate.",
            back: "Ligands are ions or molecules that donate a lone pair to the central metal atom. Monodentate: one donor atom (e.g., NH₃, Cl⁻, H₂O). Bidentate: two donor atoms (e.g., ethylenediamine — en, oxalate — C₂O₄²⁻).",
          },
          {
            front: "What is the crystal field theory (CFT)?",
            back: "CFT explains bonding in coordination compounds. Ligands are treated as point charges that split the d-orbitals of the central metal ion into two sets of different energies. In octahedral complexes: t₂g (lower energy) and eg (higher energy).",
          },
          {
            front: "What is the spectrochemical series?",
            back: "An ordering of ligands by their ability to split d-orbitals (field strength). Weak → Strong: I⁻ < Br⁻ < Cl⁻ < F⁻ < OH⁻ < H₂O < NH₃ < en < NO₂⁻ < CN⁻ < CO.",
          },
          {
            front: "What is the lanthanide contraction?",
            back: "The steady decrease in atomic and ionic radii of lanthanides (La to Lu) due to poor shielding by 4f electrons. This causes elements after the lanthanides (e.g., Hf, Ta) to have similar radii to their 4d counterparts (Zr, Nb).",
          },
          {
            front: "What is the common ion effect?",
            back: "The suppression of the ionisation of a weak electrolyte by adding a strong electrolyte having a common ion. E.g., adding NaCl to a solution of CH₃COOH suppresses the dissociation of acetic acid.",
          },
        ],
      },
    },
  });

  console.log(`✔  Created deck "${chemDeck.title}" with 25 cards (id: ${chemDeck.id})`);
  console.log("\nSeeding complete!");
}

main()
  .catch((e) => {
    console.error("Seeding failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
