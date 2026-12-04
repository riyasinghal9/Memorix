import React, { useState } from "react";
import {
  Alert, Image, StyleSheet, Text,
  TextInput, TouchableOpacity, View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import * as ImageManipulator from "expo-image-manipulator";
import {
  useAudioRecorder, RecordingPresets,
  requestRecordingPermissionsAsync, setAudioModeAsync,
} from "expo-audio";
import { X as XIcon } from "lucide-react-native";
import { api } from "../../api";
import { useResponsive } from "../../hooks/useResponsive";
import { useTheme } from "../../hooks/useTheme";
import { FormattingToolbar } from "../FormattingToolbar";
import { parseClozeInput, previewCloze } from "../../cloze";
import { useSopConfiguration } from "../../hooks/useSopConfiguration";
import { checkSopGuidelines } from "@flashcards/shared";

type Props = {
  deckId: string;
  onCardAdded: () => void;
};

export function AddCardSection({ deckId, onCardAdded }: Props) {
  const { typography: t } = useResponsive();
  const { colors } = useTheme();
  const { settings: sopSettings, shouldEnforce: enforceSop } = useSopConfiguration();

  const [cardType, setCardType]   = useState<"basic" | "cloze">("basic");
  const [category, setCategory]   = useState<"factual" | "conceptual">("factual");
  const [front, setFront]         = useState("");
  const [back, setBack]           = useState("");
  const [clozeText, setClozeText] = useState("");
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [selectedAudio, setSelectedAudio] = useState<string | null>(null);
  const [isRecording, setIsRecording]     = useState(false);

  const [frontSelection, setFrontSelection]   = useState({ start: 0, end: 0 });
  const [backSelection, setBackSelection]     = useState({ start: 0, end: 0 });
  const [clozeSelection, setClozeSelection]   = useState({ start: 0, end: 0 });

  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const parsedCloze = parseClozeInput(clozeText.trim());
  const clozeAnswer = typeof parsedCloze === "string" ? "" : parsedCloze.answer;

  async function pickImage() {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Permission needed", "Please grant camera roll permissions");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: "images" as any,
      allowsEditing: true,
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) {
      const { uri: compressedUri } = await ImageManipulator.manipulateAsync(
        result.assets[0].uri,
        [{ resize: { width: 1200 } }],
        { compress: 0.75, format: ImageManipulator.SaveFormat.JPEG }
      );
      setSelectedImage(compressedUri);
    }
  }

  async function startRecording() {
    try {
      const { status } = await requestRecordingPermissionsAsync();
      if (status !== "granted") {
        Alert.alert("Permission needed", "Please grant microphone permissions");
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      recorder.record();
      setIsRecording(true);
    } catch (err) {
      Alert.alert("Failed to start recording", String(err));
    }
  }

  async function stopRecording() {
    try {
      setIsRecording(false);
      await recorder.stop();
      setSelectedAudio(recorder.uri);
    } catch (err) {
      Alert.alert("Failed to stop recording", String(err));
    }
  }

  function resetForm() {
    setFront(""); setBack(""); setClozeText("");
    setSelectedImage(null); setSelectedAudio(null);
  }

  async function handleAdd() {
    if (cardType === "basic") {
      if (!front.trim() || !back.trim()) {
        Alert.alert("Missing Info", "Both front and back are required.");
        return;
      }
    } else {
      if (!clozeText.trim()) {
        Alert.alert("Missing Info", "Cloze text is required.");
        return;
      }
      if (typeof parsedCloze === "string") {
        Alert.alert("Invalid Format", parsedCloze);
        return;
      }
    }

    const writingWarnings = enforceSop
      ? checkSopGuidelines(cardType === "cloze" ? clozeText : front, cardType === "cloze" ? clozeAnswer : back, "", sopSettings)
      : [];
    if (writingWarnings.length > 0) {
      Alert.alert("Writing Check", [...new Set(writingWarnings)].join("\n"));
      return;
    }

    try {
      const card = cardType === "basic"
        ? await api.addCard(deckId, front.trim(), back.trim(), category)
        : await api.addClozeCard(deckId, clozeText.trim(), clozeAnswer, category);

      if (selectedImage && card.id) {
        try { await api.uploadCardImage(card.id, selectedImage, "image.jpg"); }
        catch (e: any) { Alert.alert("Image upload failed", e?.message ?? "Unknown error"); }
      }
      if (selectedAudio && card.id) {
        try { await api.uploadCardAudio(card.id, selectedAudio, "audio.m4a"); }
        catch (e: any) { Alert.alert("Audio upload failed", e?.message ?? "Unknown error"); }
      }

      resetForm();
      onCardAdded();
    } catch (e: any) {
      Alert.alert("Failed", e?.message ?? "Unknown error");
    }
  }

  const liveWritingWarnings = enforceSop
    ? checkSopGuidelines(cardType === "cloze" ? clozeText : front, cardType === "cloze" ? clozeAnswer : back, "", sopSettings)
    : [];

  return (
    <View>
      {/* Card type selector */}
      <View style={s.row}>
        <TouchableOpacity
          style={[s.typeBtn, { backgroundColor: colors.bgInput, borderColor: colors.borderLight }, cardType === "basic" && { borderColor: colors.purple }]}
          onPress={() => setCardType("basic")}
          accessibilityLabel="Basic Q and A card type"
          accessibilityRole="radio"
          accessibilityState={{ selected: cardType === "basic" }}
        >
          <Text style={[s.typeBtnText, { fontSize: t.label, color: colors.textMuted }, cardType === "basic" && { color: colors.purple }]}>
            Basic Q&A
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[s.typeBtn, { backgroundColor: colors.bgInput, borderColor: colors.borderLight }, cardType === "cloze" && { borderColor: colors.purple }]}
          onPress={() => setCardType("cloze")}
          accessibilityLabel="Fill in the blank card type"
          accessibilityRole="radio"
          accessibilityState={{ selected: cardType === "cloze" }}
        >
          <Text style={[s.typeBtnText, { fontSize: t.label, color: colors.textMuted }, cardType === "cloze" && { color: colors.purple }]}>
            Fill-in-Blank
          </Text>
        </TouchableOpacity>
      </View>

      {/* Category selector */}
      <><Text style={{ fontSize: t.label, fontWeight: "600", color: colors.textSecondary, marginBottom: 8 }}>
    Card Category
  </Text><View style={s.row}>
      <TouchableOpacity
        style={[s.typeBtn, category === "factual" && { backgroundColor: colors.categoryFactualBg, borderColor: colors.categoryFactual }]}
        onPress={() => setCategory("factual")}
        accessibilityLabel="Factual category"
        accessibilityRole="radio"
        accessibilityState={{ selected: category === "factual" }}
      >
        <Text style={{ fontSize: t.label, fontWeight: "700", color: colors.categoryFactual, marginBottom: 2 }}>F</Text>
        <Text style={[s.typeBtnText, { fontSize: t.label }, category === "factual" && { color: colors.categoryFactual }]}>
          Factual
        </Text>
        <Text style={{ fontSize: t.tiny, color: colors.textMuted, textAlign: "center", marginTop: 2 }}>Direct recall</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[s.typeBtn, category === "conceptual" && { backgroundColor: colors.categoryConceptualBg, borderColor: colors.categoryConceptual }]}
        onPress={() => setCategory("conceptual")}
        accessibilityLabel="Conceptual category"
        accessibilityRole="radio"
        accessibilityState={{ selected: category === "conceptual" }}
      >
        <Text style={{ fontSize: t.label, fontWeight: "700", color: colors.categoryConceptual, marginBottom: 2 }}>C</Text>
        <Text style={[s.typeBtnText, { fontSize: t.label }, category === "conceptual" && { color: colors.categoryConceptual }]}>
          Conceptual
        </Text>
        <Text style={{ fontSize: t.tiny, color: colors.textMuted, textAlign: "center", marginTop: 2 }}>Understanding</Text>
      </TouchableOpacity>
    </View></>

      {/* Card content inputs */}
      {cardType === "basic" ? (
        <>
          <FormattingToolbar value={front} onChangeText={setFront} selection={frontSelection} compact />
          <TextInput
            placeholder="Front (question)"
            value={front}
            maxLength={enforceSop ? sopSettings.questionMaxChars : undefined}
            onChangeText={setFront}
            onSelectionChange={(e) => { const sel = e.nativeEvent.selection; setFrontSelection(sel); }}
            style={[s.input, { fontSize: t.body, backgroundColor: colors.bgInput, borderColor: colors.borderLight, color: colors.text }]}
            placeholderTextColor={colors.textMuted}
            multiline
            accessibilityLabel="Card front question"
          />
          <FormattingToolbar value={back} onChangeText={setBack} selection={backSelection} compact />
          <TextInput
            placeholder="Back (answer)"
            value={back}
            maxLength={enforceSop ? sopSettings.answerMaxChars : undefined}
            onChangeText={setBack}
            onSelectionChange={(e) => { const sel = e.nativeEvent.selection; setBackSelection(sel); }}
            style={[s.input, { fontSize: t.body, backgroundColor: colors.bgInput, borderColor: colors.borderLight, color: colors.text }]}
            placeholderTextColor={colors.textMuted}
            multiline
            accessibilityLabel="Card back answer"
          />
        </>
      ) : (
        <>
          <View style={[s.clozeInfo, { backgroundColor: colors.bgInput }]}>
            <Text style={{ fontSize: t.tiny, color: colors.purple, fontWeight: "600" }}>Type the answer in [square brackets]</Text>
            <Text style={{ fontSize: t.tiny, color: colors.textMuted, marginTop: 4 }}>
              Example: Red blood cells carry [oxygen].
            </Text>
          </View>
          <FormattingToolbar value={clozeText} onChangeText={setClozeText} selection={clozeSelection} compact />
          <TextInput
            placeholder="Example: The powerhouse of the cell is [mitochondria]."
            value={clozeText}
            maxLength={enforceSop ? sopSettings.questionMaxChars : undefined}
            onChangeText={setClozeText}
            onSelectionChange={(e) => { const sel = e.nativeEvent.selection; setClozeSelection(sel); }}
            style={[s.input, { fontSize: t.body, minHeight: 100, backgroundColor: colors.bgInput, borderColor: colors.borderLight, color: colors.text }]}
            placeholderTextColor={colors.textMuted}
            multiline
            accessibilityLabel="Cloze deletion text"
          />
          {clozeText.trim() && (
            <View style={[s.clozePreview, { backgroundColor: colors.bgInput, borderColor: colors.border }]}>
              <Text style={{ fontSize: t.tiny, fontWeight: "500", color: colors.textMuted, marginBottom: 6 }}>Preview:</Text>
              <Text style={{ fontSize: t.small, color: colors.text }}>
                {previewCloze(clozeText)}
              </Text>
            </View>
          )}
        </>
      )}

      {liveWritingWarnings.length > 0 && (
        <View style={[s.warningBox, { backgroundColor: colors.bgInput, borderColor: colors.danger }]}>
          <Text style={{ fontSize: t.tiny, fontWeight: "700", color: colors.danger, marginBottom: 4 }}>
            Writing check
          </Text>
          {liveWritingWarnings.map((warning) => (
            <Text key={warning} style={{ fontSize: t.tiny, color: colors.textSecondary }}>
              • {warning}
            </Text>
          ))}
        </View>
      )}

      {/* Media attachments */}
      <><View style={{ marginBottom: 16 }}>
    <Text style={{ fontSize: t.label, fontWeight: "600", color: colors.textSecondary, marginBottom: 8 }}>
      Add Media (Optional)
    </Text>

    <TouchableOpacity style={[s.mediaBtn, { backgroundColor: colors.bgInput, borderColor: colors.borderLight }]} onPress={pickImage} accessibilityLabel={selectedImage ? "Change image" : "Add image"} accessibilityRole="button">
      <Text style={{ fontSize: t.small, marginRight: 8, fontWeight: "600", color: colors.purple }}>Image</Text>
      <Text style={{ fontSize: t.small, color: colors.purple, fontWeight: "600" }}>
        {selectedImage ? "Change Image" : "Add Image"}
      </Text>
    </TouchableOpacity>
    {selectedImage && (
      <View style={s.mediaPreview}>
        <Image source={{ uri: selectedImage }} style={s.imagePreview} resizeMode="cover" />
        <TouchableOpacity style={s.removeMediaBtn} onPress={() => setSelectedImage(null)}>
          <XIcon size={16} color="#FFF" />
        </TouchableOpacity>
      </View>
    )}

    <TouchableOpacity
      style={[s.mediaBtn, { backgroundColor: colors.bgInput, borderColor: colors.borderLight }, isRecording && { borderColor: colors.danger }]}
      onPress={isRecording ? stopRecording : startRecording}
      accessibilityLabel={isRecording ? "Stop recording audio" : "Record audio"}
      accessibilityRole="button"
    >
      <Text style={{ fontSize: t.small, marginRight: 8, fontWeight: "600", color: isRecording ? colors.danger : colors.accent }}>
        {isRecording ? "Stop" : "Rec"}
      </Text>
      <Text style={{ fontSize: t.small, color: isRecording ? colors.danger : colors.accent, fontWeight: "600" }}>
        {isRecording ? "Stop Recording" : selectedAudio ? "Re-record Audio" : "Record Audio"}
      </Text>
    </TouchableOpacity>
    {selectedAudio && !isRecording && (
      <View style={[s.audioPreview, { backgroundColor: colors.bgInput }]}>
        <Text style={{ fontSize: t.tiny, color: colors.textMuted }}>Audio recorded</Text>
        <TouchableOpacity onPress={() => setSelectedAudio(null)}>
          <Text style={{ fontSize: t.small, color: colors.danger, fontWeight: "600" }}>Remove</Text>
        </TouchableOpacity>
      </View>
    )}
  </View><TouchableOpacity style={[s.addBtn, { backgroundColor: colors.success }]} onPress={handleAdd} accessibilityLabel={`Add ${cardType === "basic" ? "basic" : "cloze"} card`} accessibilityRole="button">
      <Text style={{ fontSize: t.body, fontWeight: "700", color: colors.textInverse }}>
        + Add {cardType === "basic" ? "Basic" : "Cloze"} Card
      </Text>
    </TouchableOpacity></>
    </View>
  );
}

const s = StyleSheet.create({
  row: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 16,
  },
  typeBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
    borderWidth: 2,
  },
  typeBtnText: {
    fontWeight: "600",
  },
  input: {
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 12,
    borderWidth: 1,
  },
  clozeInfo: {
    padding: 10,
    borderRadius: 8,
    marginBottom: 12,
  },
  clozePreview: {
    padding: 12,
    borderRadius: 8,
    marginTop: -4,
    marginBottom: 12,
    borderWidth: 1,
  },
  warningBox: {
    padding: 10,
    borderRadius: 8,
    marginBottom: 12,
    borderWidth: 1,
  },
  mediaBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    paddingVertical: 12,
    marginBottom: 8,
    borderWidth: 1,
  },
  mediaPreview: {
    position: "relative",
    marginBottom: 12,
    borderRadius: 12,
    overflow: "hidden",
  },
  imagePreview: {
    width: "100%",
    height: 160,
    borderRadius: 12,
  },
  removeMediaBtn: {
    position: "absolute",
    top: 8,
    right: 8,
    backgroundColor: "rgba(0,0,0,0.6)",
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  audioPreview: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
  },
  addBtn: {
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
});
