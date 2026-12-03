/**
 * Seed script for Content Governance features.
 *
 * Creates test users (Admin, Content Lead, Creators), taxonomy,
 * decks with 40+ cards (to test batch submission), review checklists,
 * and card versions — so every new feature can be exercised.
 *
 * Usage: npx tsx scripts/seed-content-governance.ts
 */

import { PrismaClient } from "@prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import bcrypt from "bcryptjs";
import "dotenv/config";

const dbUrl = process.env.DATABASE_URL ?? "file:./prisma/dev.db";
const adapter = new PrismaBetterSqlite3({ url: dbUrl });
const prisma = new PrismaClient({ adapter } as any);

// ── Helpers ──────────────────────────────────────────────────────────

function publicId(len = 6): string {
  const CHARSET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  let id = "";
  for (let i = 0; i < len; i++) id += CHARSET[Math.floor(Math.random() * CHARSET.length)];
  return id;
}

// ── Medical card data (40+ per deck to satisfy batch submission) ─────

const ANATOMY_CARDS = [
  { front: "What is the largest organ of the human body?", back: "Skin (integumentary system)" },
  { front: "Name the 4 chambers of the heart.", back: "Right atrium, right ventricle, left atrium, left ventricle" },
  { front: "What nerve innervates the diaphragm?", back: "Phrenic nerve (C3, C4, C5)" },
  { front: "What is the blood supply to the heart?", back: "Left and right coronary arteries (from aorta)" },
  { front: "Name the 3 layers of the meninges.", back: "Dura mater, arachnoid mater, pia mater (from outside in)" },
  { front: "What passes through the foramen magnum?", back: "Medulla oblongata, vertebral arteries, spinal cord" },
  { front: "What is the origin and insertion of the biceps brachii?", back: "Origin: short head from coracoid, long head from supraglenoid tubercle. Insertion: radial tuberosity" },
  { front: "Name the branches of the external carotid artery.", back: "STA, ascending pharyngeal, lingual, facial, occipital, posterior auricular, maxillary, superficial temporal" },
  { front: "What is the nerve supply of the tongue?", back: "Motor: hypoglossal (CN XII). Sensory: anterior 2/3 lingual nerve (CN V3), posterior 1/3 glossopharyngeal (CN IX)" },
  { front: "What are the boundaries of the femoral triangle?", back: "Superior: inguinal ligament. Medial: adductor longus. Lateral: sartorius" },
  { front: "Name the rotator cuff muscles.", back: "Supraspinatus, infraspinatus, teres minor, subscapularis (SITS)" },
  { front: "What is the blood-brain barrier composed of?", back: "Tight junctions between endothelial cells, basement membrane, astrocyte foot processes" },
  { front: "What are the components of the portal triad?", back: "Hepatic artery, portal vein, bile duct" },
  { front: "Name the parts of the small intestine.", back: "Duodenum, jejunum, ileum" },
  { front: "What is the nerve supply of the lateral rectus muscle?", back: "Abducens nerve (CN VI)" },
  { front: "What are the contents of the carotid sheath?", back: "Common/internal carotid artery, internal jugular vein, vagus nerve (CN X)" },
  { front: "Name the 5 lumbar vertebrae landmarks.", back: "L1: conus medullaris. L2: end of spinal cord. L3-L4: lumbar puncture site. L4: iliac crest level" },
  { front: "What is the arterial supply of the stomach?", back: "Left/right gastric, left/right gastroepiploic, short gastric arteries (all from celiac trunk)" },
  { front: "Name the muscles of mastication.", back: "Masseter, temporalis, medial pterygoid, lateral pterygoid (all innervated by CN V3)" },
  { front: "What passes through the superior orbital fissure?", back: "CN III, IV, V1, VI, superior ophthalmic vein" },
  { front: "What is the lymphatic drainage of the breast?", back: "75% to axillary lymph nodes. Also internal mammary and supraclavicular nodes" },
  { front: "Name the branches of the brachial plexus.", back: "Roots (C5-T1) → Trunks → Divisions → Cords → Branches. Mnemonic: Robert Taylor Drinks Cold Beer" },
  { front: "What are the 3 parts of the pharynx?", back: "Nasopharynx, oropharynx, laryngopharynx" },
  { front: "What is the blood supply of the kidney?", back: "Renal artery (from abdominal aorta) → segmental → interlobar → arcuate → interlobular → afferent arteriole" },
  { front: "Name the carpal bones.", back: "Scaphoid, lunate, triquetrum, pisiform, trapezium, trapezoid, capitate, hamate. Mnemonic: Some Lovers Try Positions That They Can't Handle" },
  { front: "What are the boundaries of the axilla?", back: "Anterior: pectoralis major/minor. Posterior: subscapularis, latissimus dorsi, teres major. Medial: serratus anterior. Lateral: humerus" },
  { front: "What is the innervation of the heart?", back: "Sympathetic: T1-T4 via cardiac nerves. Parasympathetic: vagus nerve (CN X)" },
  { front: "Name the layers of the scalp.", back: "Skin, Connective tissue, Aponeurosis, Loose areolar tissue, Periosteum (SCALP)" },
  { front: "What passes through the inguinal canal in males?", back: "Spermatic cord (containing vas deferens, testicular artery, pampiniform plexus, ilioinguinal nerve)" },
  { front: "What are the surface markings of the pleura?", back: "Starts at sternoclavicular joint, meets at sternal angle, descends to 6th costal cartilage (right) or 4th (left), reflects at 8th rib mid-clavicular line" },
  { front: "Name the 12 cranial nerves.", back: "I-Olfactory, II-Optic, III-Oculomotor, IV-Trochlear, V-Trigeminal, VI-Abducens, VII-Facial, VIII-Vestibulocochlear, IX-Glossopharyngeal, X-Vagus, XI-Accessory, XII-Hypoglossal" },
  { front: "What is the course of the thoracic duct?", back: "Starts at cisterna chyli (L1-L2), passes through aortic hiatus, ascends in posterior mediastinum, drains into left subclavian-IJV junction" },
  { front: "Name the muscles of the anterior compartment of the thigh.", back: "Quadriceps femoris (rectus femoris, vastus lateralis, vastus medialis, vastus intermedius), sartorius, iliopsoas" },
  { front: "What are the tributaries of the portal vein?", back: "Superior mesenteric vein, splenic vein, inferior mesenteric vein, left/right gastric veins" },
  { front: "What is the nerve root value of the knee jerk reflex?", back: "L3-L4 (femoral nerve)" },
  { front: "Name the structures passing posterior to the medial malleolus.", back: "Tom, Dick and Very Nervous Harry: Tibialis posterior, flexor Digitorum longus, posterior tibial Vein/artery, tibial Nerve, flexor Hallucis longus" },
  { front: "What is the blood supply of the brain?", back: "Anterior circulation: internal carotid → ACA, MCA. Posterior: vertebral → basilar → PCA. Connected by Circle of Willis" },
  { front: "Name the ligaments of the knee joint.", back: "ACL, PCL, MCL, LCL, patellar ligament, menisci (medial and lateral)" },
  { front: "What is the anatomical snuffbox and its contents?", back: "Depression at base of thumb. Floor: scaphoid, trapezium. Contents: radial artery. Tenderness here suggests scaphoid fracture" },
  { front: "Name the openings of the diaphragm.", back: "T8: IVC. T10: esophagus + vagus. T12: aorta + thoracic duct + azygos vein" },
  { front: "What are the dermatomes of the upper limb?", back: "C5: lateral arm. C6: lateral forearm/thumb. C7: middle finger. C8: medial forearm/ring+little finger. T1: medial arm" },
  { front: "Name the tarsal bones.", back: "Talus, calcaneus, navicular, medial/intermediate/lateral cuneiforms, cuboid" },
];

const PHARMACOLOGY_CARDS = [
  { front: "What is the mechanism of action of metformin?", back: "Activates AMPK, decreases hepatic glucose production, increases insulin sensitivity" },
  { front: "Name the side effects of ACE inhibitors.", back: "Dry cough, hyperkalemia, angioedema, first-dose hypotension, teratogenicity" },
  { front: "What is the antidote for heparin overdose?", back: "Protamine sulfate" },
  { front: "Name the mechanism of action of statins.", back: "HMG-CoA reductase inhibitors — decrease cholesterol synthesis in liver" },
  { front: "What is the mechanism of action of warfarin?", back: "Inhibits vitamin K epoxide reductase → blocks synthesis of factors II, VII, IX, X" },
  { front: "Name the drug of choice for status epilepticus.", back: "IV lorazepam (or diazepam), followed by IV phenytoin" },
  { front: "What is the antidote for organophosphate poisoning?", back: "Atropine + pralidoxime (2-PAM)" },
  { front: "Name the side effects of corticosteroids.", back: "Cushing syndrome, osteoporosis, hyperglycemia, immunosuppression, peptic ulcer, cataracts" },
  { front: "What is the mechanism of action of SSRIs?", back: "Selectively inhibit serotonin reuptake at the synaptic cleft" },
  { front: "Name a drug that causes SLE-like syndrome.", back: "Hydralazine, procainamide, isoniazid, methyldopa. Mnemonic: HPIM" },
  { front: "What is the antidote for benzodiazepine overdose?", back: "Flumazenil" },
  { front: "Name the mechanism of action of beta-blockers.", back: "Block beta-adrenergic receptors → decrease heart rate, contractility, and renin release" },
  { front: "What is the drug of choice for Mycobacterium tuberculosis?", back: "RIPE: Rifampicin, Isoniazid, Pyrazinamide, Ethambutol" },
  { front: "Name the mechanism of action of penicillin.", back: "Inhibits transpeptidase (PBP) → prevents cross-linking of peptidoglycan in bacterial cell wall" },
  { front: "What drug causes grey baby syndrome?", back: "Chloramphenicol (due to immature liver glucuronidation in neonates)" },
  { front: "Name the mechanism of action of allopurinol.", back: "Xanthine oxidase inhibitor — decreases uric acid synthesis" },
  { front: "What is the antidote for methanol poisoning?", back: "Fomepizole (or ethanol) + dialysis" },
  { front: "Name the mechanism of action of omeprazole.", back: "Irreversible proton pump (H+/K+ ATPase) inhibitor in gastric parietal cells" },
  { front: "What drug is contraindicated in G6PD deficiency?", back: "Primaquine, dapsone, sulfonamides, nitrofurantoin" },
  { front: "Name the mechanism of action of cyclosporine.", back: "Calcineurin inhibitor — blocks T-cell activation by inhibiting IL-2 transcription" },
  { front: "What is the dose-limiting toxicity of doxorubicin?", back: "Dilated cardiomyopathy (dose-dependent, irreversible)" },
  { front: "Name the mechanism of action of lithium.", back: "Inhibits inositol monophosphatase and GSK-3β. Mood stabilizer for bipolar disorder" },
  { front: "What are the side effects of aminoglycosides?", back: "Nephrotoxicity, ototoxicity (vestibular and cochlear), neuromuscular blockade" },
  { front: "Name the antidote for acetaminophen overdose.", back: "N-acetylcysteine (NAC) — replenishes glutathione" },
  { front: "What is the mechanism of action of nitroglycerin?", back: "Releases NO → activates guanylyl cyclase → increases cGMP → venodilation → decreased preload" },
  { front: "Name the drug interactions of MAO inhibitors.", back: "Tyramine-containing foods (cheese, wine) → hypertensive crisis. SSRIs → serotonin syndrome" },
  { front: "What is the mechanism of action of insulin?", back: "Binds insulin receptor (tyrosine kinase) → GLUT4 translocation → glucose uptake in muscle/fat" },
  { front: "Name the mechanism of action of digoxin.", back: "Inhibits Na+/K+ ATPase → increases intracellular Ca2+ → positive inotropy" },
  { front: "What is the treatment for digitalis toxicity?", back: "Digoxin-specific antibody fragments (Digibind). Correct hypokalemia. Avoid calcium" },
  { front: "Name the mechanism of action of amphotericin B.", back: "Binds ergosterol in fungal membranes → forms pores → cell death. Nephrotoxic" },
  { front: "What is the mechanism of action of tamoxifen?", back: "Selective estrogen receptor modulator (SERM) — antagonist in breast, agonist in endometrium/bone" },
  { front: "Name the side effects of methotrexate.", back: "Myelosuppression, hepatotoxicity, pulmonary fibrosis, mucositis. Rescue with leucovorin" },
  { front: "What drug causes disulfiram-like reaction?", back: "Metronidazole, certain cephalosporins, chlorpropamide, griseofulvin" },
  { front: "Name the mechanism of action of aspirin.", back: "Irreversibly inhibits COX-1 and COX-2 → decreases prostaglandin and thromboxane A2 synthesis" },
  { front: "What is the treatment for methicillin-resistant Staph aureus (MRSA)?", back: "Vancomycin (IV) or linezolid, daptomycin, TMP-SMX" },
  { front: "Name the mechanism of action of carbamazepine.", back: "Blocks voltage-gated Na+ channels → stabilizes neuronal membranes. Used for trigeminal neuralgia, seizures" },
  { front: "What are the zero-order kinetics drugs?", back: "Phenytoin, ethanol, aspirin (at high doses). Mnemonic: PEA" },
  { front: "Name the mechanism of action of montelukast.", back: "Leukotriene receptor antagonist (blocks CysLT1) — used in asthma prophylaxis" },
  { front: "What is the mechanism of action of sildenafil?", back: "PDE-5 inhibitor → prevents cGMP breakdown → smooth muscle relaxation in corpus cavernosum" },
  { front: "Name the side effects of isoniazid.", back: "Peripheral neuropathy (prevent with pyridoxine/B6), hepatotoxicity, SLE-like syndrome" },
  { front: "What is the antidote for cyanide poisoning?", back: "Hydroxocobalamin, or sodium nitrite + sodium thiosulfate" },
  { front: "Name the mechanism of action of clonidine.", back: "Central alpha-2 agonist → decreases sympathetic outflow → lowers BP" },
];

async function main() {
  console.log("🏗️  Seeding content governance test data...\n");

  // ── 1. Create users with roles ────────────────────────────────────
  const hash = await bcrypt.hash("password123", 12);

  const admin = await prisma.user.upsert({
    where: { email: "admin@memorix.app" },
    update: { role: "ADMIN" } as any,
    create: {
      email: "admin@memorix.app",
      passwordHash: hash,
      displayName: "Admin User",
      tier: "PRO",
      role: "ADMIN",
    } as any,
  });

  const contentLead = await prisma.user.upsert({
    where: { email: "lead@memorix.app" },
    update: { role: "CONTENT_LEAD" } as any,
    create: {
      email: "lead@memorix.app",
      passwordHash: hash,
      displayName: "Dr. Sharma (Content Lead)",
      tier: "PRO",
      role: "CONTENT_LEAD",
    } as any,
  });

  const creator1 = await prisma.user.upsert({
    where: { email: "creator1@memorix.app" },
    update: { role: "CREATOR" } as any,
    create: {
      email: "creator1@memorix.app",
      passwordHash: hash,
      displayName: "Dr. Patel (Creator)",
      tier: "FREE",
      role: "CREATOR",
    } as any,
  });

  const creator2 = await prisma.user.upsert({
    where: { email: "creator2@memorix.app" },
    update: { role: "CREATOR" } as any,
    create: {
      email: "creator2@memorix.app",
      passwordHash: hash,
      displayName: "Dr. Gupta (Creator)",
      tier: "FREE",
      role: "CREATOR",
    } as any,
  });

  console.log("✅ Users created:");
  console.log(`   Admin:        admin@memorix.app    (password: password123)`);
  console.log(`   Content Lead: lead@memorix.app     (password: password123)`);
  console.log(`   Creator 1:    creator1@memorix.app (password: password123)`);
  console.log(`   Creator 2:    creator2@memorix.app (password: password123)`);

  // ── 2. Create taxonomy (Subject → Topic → Subtopic) ──────────────
  const subjects = [
    {
      name: "Anatomy",
      topics: [
        { name: "Head & Neck", subtopics: ["Cranial Nerves", "Pharynx", "Larynx", "Orbit"] },
        { name: "Thorax", subtopics: ["Heart", "Lungs", "Mediastinum", "Diaphragm"] },
        { name: "Abdomen", subtopics: ["GI Tract", "Liver", "Kidney", "Retroperitoneum"] },
        { name: "Upper Limb", subtopics: ["Shoulder", "Arm", "Forearm", "Hand"] },
        { name: "Lower Limb", subtopics: ["Hip", "Thigh", "Knee", "Foot"] },
      ],
    },
    {
      name: "Pharmacology",
      topics: [
        { name: "Autonomic Pharmacology", subtopics: ["Cholinergics", "Adrenergics", "Ganglionic Blockers"] },
        { name: "Cardiovascular Drugs", subtopics: ["Antihypertensives", "Antiarrhythmics", "Antianginals", "Heart Failure Drugs"] },
        { name: "CNS Pharmacology", subtopics: ["Antiepileptics", "Antidepressants", "Antipsychotics", "Anxiolytics"] },
        { name: "Antimicrobials", subtopics: ["Antibacterials", "Antifungals", "Antivirals", "Antiparasitics"] },
        { name: "Chemotherapy", subtopics: ["Alkylating Agents", "Antimetabolites", "Targeted Therapy"] },
      ],
    },
    {
      name: "Physiology",
      topics: [
        { name: "Cardiovascular", subtopics: ["Cardiac Cycle", "Blood Pressure", "ECG"] },
        { name: "Respiratory", subtopics: ["Lung Volumes", "Gas Exchange", "Acid-Base"] },
        { name: "Renal", subtopics: ["GFR", "Tubular Function", "Acid-Base Balance"] },
      ],
    },
  ];

  // Clear old taxonomy
  await prisma.subtopic.deleteMany({});
  await prisma.topic.deleteMany({});
  await prisma.subject.deleteMany({});

  for (const s of subjects) {
    const subject = await prisma.subject.create({ data: { name: s.name } });
    for (const t of s.topics) {
      const topic = await prisma.topic.create({ data: { name: t.name, subjectId: subject.id } });
      for (const st of t.subtopics) {
        await prisma.subtopic.create({ data: { name: st, topicId: topic.id } });
      }
    }
  }

  const allSubjects = await prisma.subject.findMany({ include: { topics: { include: { subtopics: true } } } });
  const anatomySubject = allSubjects.find((s) => s.name === "Anatomy")!;
  const pharmaSubject = allSubjects.find((s) => s.name === "Pharmacology")!;
  const totalSubtopics = allSubjects.reduce((s, sub) => s + sub.topics.reduce((t, top) => t + top.subtopics.length, 0), 0);
  console.log(`\n✅ Taxonomy created: ${allSubjects.length} subjects, ${allSubjects.reduce((s, sub) => s + sub.topics.length, 0)} topics, ${totalSubtopics} subtopics`);

  // ── 3. Create decks with governance fields ────────────────────────

  // Clean old test decks
  const oldDecks = await prisma.deck.findMany({
    where: { title: { in: ["Anatomy – Head & Neck (Batch 1)", "Pharmacology – Core Drugs (Batch 1)", "Anatomy – Thorax (Draft)", "Pharmacology – Rejected Batch"] } },
  });
  for (const d of oldDecks) {
    await prisma.reviewChecklist.deleteMany({ where: { deckId: d.id } });
    await prisma.cardVersion.deleteMany({ where: { card: { deckId: d.id } } });
    await prisma.card.deleteMany({ where: { deckId: d.id } });
    await prisma.deck.delete({ where: { id: d.id } });
  }

  // Deck 1: Submitted with 42 cards (ready for review)
  const deck1 = await prisma.deck.create({
    data: {
      publicId: publicId(),
      title: "Anatomy – Head & Neck (Batch 1)",
      description: "42 high-yield anatomy cards covering head & neck region",
      ownerUserId: creator1.id,
      isPublicCatalog: false,
      status: "SUBMITTED",
      assignedTo: creator1.id,
      targetCardCount: 42,
      deadline: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days from now
      submittedAt: new Date(),
      subjectId: anatomySubject.id,
      topicId: anatomySubject.topics[0].id,
    } as any,
  });

  for (const c of ANATOMY_CARDS) {
    await prisma.card.create({
      data: {
        publicId: publicId(),
        deckId: deck1.id,
        front: c.front,
        back: c.back,
        difficulty: Math.floor(Math.random() * 4) + 1,
        subjectId: anatomySubject.id,
        topicId: anatomySubject.topics[0].id,
      } as any,
    });
  }

  // Deck 2: Approved with 42 cards (testing immutability + version history)
  const deck2 = await prisma.deck.create({
    data: {
      publicId: publicId(),
      title: "Pharmacology – Core Drugs (Batch 1)",
      description: "42 cards covering essential pharmacology concepts",
      ownerUserId: creator2.id,
      isPublicCatalog: false,
      status: "APPROVED",
      assignedTo: creator2.id,
      targetCardCount: 42,
      deadline: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), // 2 days ago (past deadline but approved)
      submittedAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
      reviewedAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
      reviewedBy: contentLead.id,
      subjectId: pharmaSubject.id,
      topicId: pharmaSubject.topics[1].id,
    } as any,
  });

  const pharmaCards = [];
  for (const c of PHARMACOLOGY_CARDS) {
    const card = await prisma.card.create({
      data: {
        publicId: publicId(),
        deckId: deck2.id,
        front: c.front,
        back: c.back,
        cardStatus: "APPROVED",
        difficulty: Math.floor(Math.random() * 4) + 1,
        subjectId: pharmaSubject.id,
        topicId: pharmaSubject.topics[1].id,
      } as any,
    });
    pharmaCards.push(card);
  }

  // Create some version history for a few pharma cards
  for (let i = 0; i < 5; i++) {
    await prisma.cardVersion.create({
      data: {
        cardId: pharmaCards[i].id,
        front: `[Draft v1] ${pharmaCards[i].front}`,
        back: `[Draft v1] ${pharmaCards[i].back}`,
        editedBy: creator2.id,
        editedAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000),
      },
    });
  }

  // Deck 3: Draft (few cards, not enough for submission — tests batch limit)
  const deck3 = await prisma.deck.create({
    data: {
      publicId: publicId(),
      title: "Anatomy – Thorax (Draft)",
      description: "Work in progress — only 10 cards so far",
      ownerUserId: creator1.id,
      isPublicCatalog: false,
      status: "DRAFT",
      assignedTo: creator1.id,
      targetCardCount: 45,
      deadline: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000), // 14 days from now
      subjectId: anatomySubject.id,
      topicId: anatomySubject.topics[1].id,
    } as any,
  });

  // Only 10 cards — below 40-card minimum
  for (let i = 0; i < 10; i++) {
    await prisma.card.create({
      data: {
        publicId: publicId(),
        deckId: deck3.id,
        front: ANATOMY_CARDS[i].front,
        back: ANATOMY_CARDS[i].back,
        difficulty: 2,
      } as any,
    });
  }

  // Deck 4: Rejected (overdue deadline)
  const deck4 = await prisma.deck.create({
    data: {
      publicId: publicId(),
      title: "Pharmacology – Rejected Batch",
      description: "Rejected due to SOP violations",
      ownerUserId: creator2.id,
      isPublicCatalog: false,
      status: "REJECTED",
      assignedTo: creator2.id,
      targetCardCount: 40,
      deadline: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000), // 10 days overdue
      submittedAt: new Date(Date.now() - 12 * 24 * 60 * 60 * 1000),
      reviewedAt: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000),
      reviewedBy: contentLead.id,
      rejectionReason: "SOP_VIOLATION",
      subjectId: pharmaSubject.id,
    } as any,
  });

  // 40 cards, some with rejection tags
  for (let i = 0; i < 40; i++) {
    const card = PHARMACOLOGY_CARDS[i % PHARMACOLOGY_CARDS.length];
    const rejectionTags = ["AMBIGUOUS_FRAMING", "MULTI_CONCEPT", "INCOMPLETE_ANSWER", "SOP_VIOLATION", "TAG_MISMATCH", "CLINICAL_INACCURACY"];
    const isRejected = i < 8; // first 8 cards rejected
    await prisma.card.create({
      data: {
        publicId: publicId(),
        deckId: deck4.id,
        front: card.front,
        back: card.back,
        cardStatus: isRejected ? "REJECTED" : "DRAFT",
        rejectionTag: isRejected ? rejectionTags[i % rejectionTags.length] : null,
        rejectionNote: isRejected ? "Fix and resubmit" : null,
      } as any,
    });
  }

  console.log(`\n✅ Decks created:`);
  console.log(`   1. "${deck1.title}" — SUBMITTED, 42 cards (ready for review)`);
  console.log(`   2. "${deck2.title}" — APPROVED, 42 cards + version history`);
  console.log(`   3. "${deck3.title}" — DRAFT, 10 cards (below batch min)`);
  console.log(`   4. "${deck4.title}" — REJECTED, 40 cards (8 rejected cards, overdue)`);

  // ── 4. Create a review checklist (for the submitted deck) ─────────
  await prisma.reviewChecklist.upsert({
    where: { deckId_reviewerId: { deckId: deck1.id, reviewerId: contentLead.id } },
    create: {
      deckId: deck1.id,
      reviewerId: contentLead.id,
      singleConcept: true,
      clearFraming: true,
      completeAnswer: false,
      sopMaintained: true,
      clinicallyAccurate: false,
    },
    update: {
      singleConcept: true,
      clearFraming: true,
      completeAnswer: false,
      sopMaintained: true,
      clinicallyAccurate: false,
    },
  });

  console.log(`\n✅ Review checklist saved for deck "${deck1.title}" (3/5 items checked)`);

  // ── Summary ───────────────────────────────────────────────────────
  console.log("\n" + "═".repeat(60));
  console.log("🎉 Content governance seed complete!");
  console.log("═".repeat(60));
  console.log("\n📌 Login credentials (all use password: password123):");
  console.log("   Admin:        admin@memorix.app");
  console.log("   Content Lead: lead@memorix.app");
  console.log("   Creator 1:    creator1@memorix.app");
  console.log("   Creator 2:    creator2@memorix.app");
  console.log("\n🧪 Test scenarios:");
  console.log("   • Login as Content Lead → Review Queue → review 'Anatomy – Head & Neck'");
  console.log("   • Login as Creator 1 → Content Decks → try submitting 'Anatomy – Thorax' (should fail: <40 cards)");
  console.log("   • Login as Admin → Taxonomy page → add/remove subjects/topics");
  console.log("   • Login as Admin → Pipeline Stats → see completion %, overdue alerts");
  console.log("   • Try creating a card with >500 char question → SOP violation");
  console.log("   • Use duplicate detection: /cards/duplicates?question=diaphragm+nerve");
  console.log("   • Try editing an approved card in deck 2 → should be blocked (immutable)");
  console.log("\n🚀 Start:");
  console.log("   cd apps/backend && npm run dev");
  console.log("   cd apps/dashboard && npm run dev");
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
