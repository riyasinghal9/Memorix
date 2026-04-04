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
import { api } from "../../api";
import { useResponsive } from "../../hooks/useResponsive";
import { useTheme } from "../../hooks/useTheme";
import { FormattingToolbar } from "../FormattingToolbar";

type Props = {
  deckId: string;
  onCardAdded: () => void;
};

export function AddCardSection({ deckId, onCardAdded }: Props) {
  const { typography: t } = useResponsive();
  const { colors } = useTheme();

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
      if (!clozeText.includes("{{blank}}")) {
        Alert.alert("Invalid Format", "Use {{blank}} to mark the blank.\n\nExample: The capital of France is {{blank}}.");
        return;
      }
    }

    try {
      const card = cardType === "basic"
        ? await api.addCard(deckId, front.trim(), back.trim(), category)
        : await api.addClozeCard(deckId, clozeText.trim(), clozeText.trim(), category);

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

  return (
    <View>
      {/* Card type selector */}
      <View style={s.row}>
        <TouchableOpacity
          style={[s.typeBtn, cardType === "basic" && s.typeBtnActive]}
          onPress={() => setCardType("basic")}
        >
          <Text style={[s.typeBtnText, { fontSize: t.label }, cardType === "basic" && s.typeBtnTextActive]}>
            Basic Q&A
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[s.typeBtn, cardType === "cloze" && s.typeBtnActive]}
          onPress={() => setCardType("cloze")}
        >
          <Text style={[s.typeBtnText, { fontSize: t.label }, cardType === "cloze" && s.typeBtnTextActive]}>
            Fill-in-Blank
          </Text>
        </TouchableOpacity>
      </View>

      {/* Category selector */}
      <Text style={{ fontSize: t.label, fontWeight: "600", color: colors.textSecondary, marginBottom: 8 }}>
        Card Category
      </Text>
      <View style={s.row}>
        <TouchableOpacity
          style={[s.typeBtn, category === "factual" && s.categoryFactualActive]}
          onPress={() => setCategory("factual")}
        >
          <Text style={{ fontSize: t.label, fontWeight: "700", color: "#1565C0", marginBottom: 2 }}>F</Text>
          <Text style={[s.typeBtnText, { fontSize: t.label }, category === "factual" && s.categoryFactualTextActive]}>
            Factual
          </Text>
          <Text style={{ fontSize: t.tiny, color: "#AAA", textAlign: "center", marginTop: 2 }}>Direct recall</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[s.typeBtn, category === "conceptual" && s.categoryConceptualActive]}
          onPress={() => setCategory("conceptual")}
        >
          <Text style={{ fontSize: t.label, fontWeight: "700", color: "#2E7D32", marginBottom: 2 }}>C</Text>
          <Text style={[s.typeBtnText, { fontSize: t.label }, category === "conceptual" && s.categoryConceptualTextActive]}>
            Conceptual
          </Text>
          <Text style={{ fontSize: t.tiny, color: "#AAA", textAlign: "center", marginTop: 2 }}>Understanding</Text>
        </TouchableOpacity>
      </View>

      {/* Card content inputs */}
      {cardType === "basic" ? (
        <>
          <FormattingToolbar value={front} onChangeText={setFront} selection={frontSelection} compact />
          <TextInput
            placeholder="Front (question)"
            value={front}
            onChangeText={setFront}
            onSelectionChange={(e) => { const sel = e.nativeEvent.selection; setFrontSelection(sel); }}
            style={[s.input, { fontSize: t.body }]}
            placeholderTextColor="#AAA"
            multiline
          />
          <FormattingToolbar value={back} onChangeText={setBack} selection={backSelection} compact />
          <TextInput
            placeholder="Back (answer)"
            value={back}
            onChangeText={setBack}
            onSelectionChange={(e) => { const sel = e.nativeEvent.selection; setBackSelection(sel); }}
            style={[s.input, { fontSize: t.body }]}
            placeholderTextColor="#AAA"
            multiline
          />
        </>
      ) : (
        <>
          <View style={s.clozeInfo}>
            <Text style={{ fontSize: t.tiny, color: "#6C63FF", fontWeight: "600" }}>Cloze Format</Text>
            <Text style={{ fontSize: t.tiny, color: "#888", marginTop: 4 }}>
              Use {`{{c1::answer}}`} to mark blanks
            </Text>
          </View>
          <FormattingToolbar value={clozeText} onChangeText={setClozeText} selection={clozeSelection} compact />
          <TextInput
            placeholder="Example: The powerhouse of the cell is {{c1::mitochondria}}."
            value={clozeText}
            onChangeText={setClozeText}
            onSelectionChange={(e) => { const sel = e.nativeEvent.selection; setClozeSelection(sel); }}
            style={[s.input, { fontSize: t.body, minHeight: 100 }]}
            placeholderTextColor="#AAA"
            multiline
          />
          {clozeText.trim() && (
            <View style={s.clozePreview}>
              <Text style={{ fontSize: t.tiny, fontWeight: "600", color: "#888", marginBottom: 6 }}>Preview:</Text>
              <Text style={{ fontSize: t.small, color: "#333" }}>
                {clozeText.replace(/\{\{c\d+::([^:}]+)(?:::([^}]+))?\}\}/g, (_, _answer, hint) =>
                  hint ? `[${hint}]` : "[...]"
                )}
              </Text>
            </View>
          )}
        </>
      )}

      {/* Media attachments */}
      <View style={{ marginBottom: 16 }}>
        <Text style={{ fontSize: t.label, fontWeight: "600", color: colors.textSecondary, marginBottom: 8 }}>
          Add Media (Optional)
        </Text>

        <TouchableOpacity style={s.mediaBtn} onPress={pickImage}>
          <Text style={{ fontSize: t.small, marginRight: 8, fontWeight: "600", color: "#6C63FF" }}>Image</Text>
          <Text style={{ fontSize: t.small, color: "#6C63FF", fontWeight: "600" }}>
            {selectedImage ? "Change Image" : "Add Image"}
          </Text>
        </TouchableOpacity>
        {selectedImage && (
          <View style={s.mediaPreview}>
            <Image source={{ uri: selectedImage }} style={s.imagePreview} resizeMode="cover" />
            <TouchableOpacity style={s.removeMediaBtn} onPress={() => setSelectedImage(null)}>
              <Text style={{ color: "#FFF", fontSize: t.heading, fontWeight: "700" }}>X</Text>
            </TouchableOpacity>
          </View>
        )}

        <TouchableOpacity
          style={[s.mediaBtn, isRecording && s.mediaBtnRecording]}
          onPress={isRecording ? stopRecording : startRecording}
        >
          <Text style={{ fontSize: t.small, marginRight: 8, fontWeight: "600", color: isRecording ? "#FF4757" : "#FF6B6B" }}>
            {isRecording ? "Stop" : "Rec"}
          </Text>
          <Text style={{ fontSize: t.small, color: isRecording ? "#FF4757" : "#FF6B6B", fontWeight: "600" }}>
            {isRecording ? "Stop Recording" : selectedAudio ? "Re-record Audio" : "Record Audio"}
          </Text>
        </TouchableOpacity>
        {selectedAudio && !isRecording && (
          <View style={s.audioPreview}>
            <Text style={{ fontSize: t.tiny, color: "#888" }}>Audio recorded</Text>
            <TouchableOpacity onPress={() => setSelectedAudio(null)}>
              <Text style={{ fontSize: t.small, color: "#FF4757", fontWeight: "600" }}>Remove</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      <TouchableOpacity style={s.addBtn} onPress={handleAdd}>
        <Text style={{ fontSize: t.body, fontWeight: "700", color: "#FFF" }}>
          + Add {cardType === "basic" ? "Basic" : "Cloze"} Card
        </Text>
      </TouchableOpacity>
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
    backgroundColor: "#F5F6FA",
    borderWidth: 2,
    borderColor: "#ECECF0",
  },
  typeBtnActive: {
    backgroundColor: "#EDE9FF",
    borderColor: "#6C63FF",
  },
  typeBtnText: {
    fontWeight: "600",
    color: "#888",
  },
  typeBtnTextActive: {
    color: "#6C63FF",
  },
  categoryFactualActive: {
    backgroundColor: "#E3F2FD",
    borderColor: "#1565C0",
  },
  categoryFactualTextActive: {
    color: "#1565C0",
  },
  categoryConceptualActive: {
    backgroundColor: "#E8F5E9",
    borderColor: "#2E7D32",
  },
  categoryConceptualTextActive: {
    color: "#2E7D32",
  },
  input: {
    backgroundColor: "#F5F6FA",
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#ECECF0",
    color: "#333",
  },
  clozeInfo: {
    backgroundColor: "#F0F4FF",
    padding: 10,
    borderRadius: 8,
    marginBottom: 12,
  },
  clozePreview: {
    backgroundColor: "#FFF9E6",
    padding: 12,
    borderRadius: 8,
    marginTop: -4,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#FFD966",
  },
  mediaBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F5F6FA",
    borderRadius: 12,
    paddingVertical: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: "#ECECF0",
  },
  mediaBtnRecording: {
    backgroundColor: "#FFF0F0",
    borderColor: "#FF4757",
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
    backgroundColor: "#F0FFF4",
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
  },
  addBtn: {
    backgroundColor: "#00B894",
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
});
