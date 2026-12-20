import * as tf from '@tensorflow/tfjs';

export const LASSE_NEURAL_VERSION = '0.3.0';

const VOCABULARY = [
  '<pad>',
  '<unk>',
  'erde',
  'planet',
  'sonne',
  'stern',
  'mond',
  'wasser',
  'pflanzen',
  'gehirn',
  'schwerkraft',
  'algorithmus',
  'programmiersprache',
  'python',
  'javascript',
  'html',
  'css',
  'variable',
  'funktion',
  'schleife',
  'bug',
  'debugging',
  'datenbank',
  'api',
  'server',
  'kunstliche',
  'intelligenz',
  'maschinelles',
  'lernen',
  'neuronales',
  'netzwerk',
  'sprachmodell',
  'training',
  'trainingsdaten',
  'transformer',
  'token',
  'hallo',
  'lasse',
  'wer',
  'bist',
  'du',
  'kannst',
  'programmieren',
  'unklar',
  'erklarung',
  'einfachen',
  'schritten',
  'beispiele',
  'fakten',
];

const LABELS = [
  'Allgemeinwissen',
  'Informatik',
  'Künstliche Intelligenz',
  'Dialog & Identität',
  'Lernverhalten',
] as const;

const WORD_TO_ID = new Map<string, number>(
  VOCABULARY.map((word, index) => [word, index])
);

const TRAINING_SAMPLES: Array<{ input: string; labelIndex: number }> = [
  { input: 'die erde ist ein planet und die sonne ein stern', labelIndex: 0 },
  { input: 'der mond umkreist die erde und wasser pflanzen', labelIndex: 0 },
  { input: 'schwerkraft gehirn erde sonne', labelIndex: 0 },
  { input: 'ein algorithmus programmiersprache python javascript', labelIndex: 1 },
  { input: 'html css variable funktion schleife', labelIndex: 1 },
  { input: 'bug debugging datenbank api server', labelIndex: 1 },
  { input: 'kunstliche intelligenz maschinelles lernen neuronales netzwerk', labelIndex: 2 },
  { input: 'sprachmodell training trainingsdaten transformer token', labelIndex: 2 },
  { input: 'hallo lasse wer bist du was kannst du programmieren', labelIndex: 3 },
  { input: 'hallo lasse', labelIndex: 3 },
  { input: 'unklar erklarung einfachen schritten beispiele fakten', labelIndex: 4 },
];

function tokenize(text: string): number[] {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => WORD_TO_ID.get(word) ?? 1);
}

function vectorize(text: string): number[] {
  const vector = new Array<number>(VOCABULARY.length).fill(0);
  for (const id of tokenize(text)) {
    vector[id] += 1;
  }
  return vector;
}

export class LasseNeuralCore {
  private model: tf.Sequential | null = null;
  private initialized = false;
  private trained = false;
  private isTraining = false;
  private epochsTrained = 0;
  private lastLoss: number | null = null;
  private lastAccuracy: number | null = null;

  async initialize(): Promise<void> {
    if (this.model) return;

    const model = tf.sequential();
    model.add(
      tf.layers.dense({
        inputShape: [VOCABULARY.length],
        units: 32,
        activation: 'relu',
      })
    );
    model.add(
      tf.layers.dense({
        units: 16,
        activation: 'relu',
      })
    );
    model.add(
      tf.layers.dense({
        units: LABELS.length,
        activation: 'softmax',
      })
    );

    model.compile({
      optimizer: tf.train.adam(0.02),
      loss: 'categoricalCrossentropy',
      metrics: ['accuracy'],
    });

    this.model = model;
    this.initialized = true;
  }

  async train(epochs = 30) {
    if (this.isTraining) {
      throw new Error('Ein Trainingslauf ist bereits aktiv.');
    }

    await this.initialize();
    this.isTraining = true;

    const inputs = TRAINING_SAMPLES.map((s) => vectorize(s.input));
    const outputs = TRAINING_SAMPLES.map((s) => {
      const oneHot = new Array<number>(LABELS.length).fill(0);
      oneHot[s.labelIndex] = 1;
      return oneHot;
    });

    const xs = tf.tensor2d(inputs);
    const ys = tf.tensor2d(outputs);
    const clampedEpochs = Math.max(5, Math.min(Math.round(epochs), 120));

    try {
      const history = await this.model!.fit(xs, ys, {
        epochs: clampedEpochs,
        shuffle: true,
        verbose: 0,
      });

      this.trained = true;
      this.epochsTrained += clampedEpochs;

      const lossList = history.history?.loss;
      const accList = history.history?.acc ?? history.history?.accuracy;

      if (Array.isArray(lossList) && lossList.length > 0) {
        const lossVal = Number(lossList[lossList.length - 1]);
        this.lastLoss = Number.isFinite(lossVal) ? Number(lossVal.toFixed(4)) : null;
      }

      if (Array.isArray(accList) && accList.length > 0) {
        const accVal = Number(accList[accList.length - 1]);
        this.lastAccuracy = Number.isFinite(accVal) ? Number(accVal.toFixed(4)) : null;
      }

      return {
        epochs: clampedEpochs,
        status: this.getStatus(),
      };
    } finally {
      this.isTraining = false;
      xs.dispose();
      ys.dispose();
    }
  }

  async predictDetailed(input: string) {
    if (!this.trained) {
      await this.train(25);
    }

    const vector = vectorize(input);
    const tensor = tf.tensor2d([vector]);

    try {
      const prediction = this.model!.predict(tensor) as tf.Tensor;
      const values = Array.from(await prediction.data());
      prediction.dispose();

      const scores = LABELS.map((label, idx) => ({
        label,
        score: Number((values[idx] ?? 0).toFixed(4)),
      })).sort((a, b) => b.score - a.score);

      return {
        label: scores[0]?.label ?? LABELS[0],
        confidence: scores[0]?.score ?? 0,
        scores,
      };
    } finally {
      tensor.dispose();
    }
  }

  async predict(input: string): Promise<string> {
    const detailed = await this.predictDetailed(input);
    return detailed.label;
  }

  getStatus() {
    return {
      name: 'LASSE NEURAL CORE',
      version: LASSE_NEURAL_VERSION,
      initialized: this.initialized,
      trained: this.trained,
      isTraining: this.isTraining,
      epochsTrained: this.epochsTrained,
      lastLoss: this.lastLoss,
      lastAccuracy: this.lastAccuracy,
      vocabSize: VOCABULARY.length,
      labels: [...LABELS],
    };
  }
}

export const lasseNeuralCore = new LasseNeuralCore();
