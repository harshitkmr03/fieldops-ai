const GUIDE_CATALOG = {
  AC_FILTER_CLEAN: {
    guideId: 'AC_FILTER_CLEAN',
    scene: 'living-room',
    applianceKind: 'ac',
    title: {
      en: 'Split AC Filter, Frost & Drain Checks',
      hi: 'स्प्लिट AC फ़िल्टर, बर्फ और ड्रेन जांच',
    },
    safetyBoundaryNote: {
      en: 'Safety Stop: Do not open the sealed copper/gas lines, indoor PCB box, or outdoor compressor cover (440V capacitor & pressurized R32/R410a refrigerant). If still not cooling after step 6, book a verified Pro.',
      hi: 'सुरक्षा सीमा: अंदरूनी PCB बॉक्स, कॉपर गैस पाइप या कंप्रेसर कवर न खोलें (हाई वोल्टेज और गैस का ख़तरा)। स्टेप 6 के बाद भी समस्या रहे तो Pro बुक करें।',
    },
    videoSearchQuery: 'split ac clean indoor mesh dust filter and check outdoor drain pipe safely',
    steps: [
      {
        stage: 1,
        visualKey: 'power-off',
        cue: {
          en: '1. Switch off AC & wall MCB',
          hi: '1. AC और दीवार की MCB बंद करें',
        },
        speech: {
          en: 'First, switch off the AC with the remote and turn off the wall power MCB for safety.',
          hi: 'सबसे पहले रिमोट से AC बंद करें और सुरक्षा के लिए दीवार वाला MCB स्विच ऑफ कर दें।',
        },
      },
      {
        stage: 1,
        visualKey: 'open-cover',
        cue: {
          en: '2. Lift front cover & wash mesh filters',
          hi: '2. आगे का कवर उठाकर Filter धोएं',
        },
        speech: {
          en: 'Gently lift the indoor front cover, slide out the two mesh dust filters, rinse with clean water, and dry completely in shade.',
          hi: 'दोनों तरफ से AC का आगे का कवर उठाएं, दोनों जाली वाले Filter निकालकर साफ़ पानी से धोएं और छांव में सुखा लें।',
        },
      },
      {
        stage: 1,
        visualKey: 'reinstall',
        cue: {
          en: '3. Reinstall filters & test airflow',
          hi: '3. Filter वापस लगाकर हवा जांचें',
        },
        speech: {
          en: 'Slide the dry filters back in, shut the front cover, switch on the MCB, and check whether cool airflow improves.',
          hi: 'सूखे Filter वापस लगाएं, कवर बंद करें, MCB चालू करें और देखें कि हवा व कूलिंग बेहतर हुई या नहीं।',
        },
      },
      {
        stage: 2,
        visualKey: 'rear-clearance',
        cue: {
          en: '4. Clear leaves/cover around outdoor grille',
          hi: '4. बाहर की यूनिट की जाली साफ़ रखें',
        },
        speech: {
          en: 'If cooling is still weak, check the outdoor unit from outside and remove leaves, plastic covers, or clothes blocking its airflow grille without opening the casing.',
          hi: 'अगर कूलिंग अभी भी कम है, तो बाहर की यूनिट को बिना खोले उसके सामने की पत्तियां, धूल या कपड़ा हटाकर खुली हवा की जगह बनाएं।',
        },
      },
      {
        stage: 2,
        visualKey: 'drain-pipe',
        cue: {
          en: '5. Check outdoor drain pipe tip for kinks/mud',
          hi: '5. बाहर के Drain पाइप का सिरा जांचें',
        },
        speech: {
          en: 'Check the outdoor condensate drain pipe end to make sure it is not bent upward, dipped inside a bucket, or blocked with mud.',
          hi: 'बाहर पानी निकलने वाले पाइप का सिरा देखें कि वह कहीं मुड़ा हुआ, पानी की बाल्टी में डूबा या मिट्टी से बंद तो नहीं है।',
        },
      },
      {
        stage: 2,
        visualKey: 'rinse-dry',
        cue: {
          en: '6. Melt coil frost on Fan mode (20 min)',
          hi: '6. बर्फ पिघलाने को 20 मिनट Fan मोड चलाएं',
        },
        speech: {
          en: 'If frost built up inside, run Fan-only mode for 20 minutes to melt ice safely, then test Cool mode at 24 degrees.',
          hi: 'अगर अंदर बर्फ जम गई हो तो 20 मिनट सिर्फ़ Fan मोड चलाकर बर्फ पिघलाएं, फिर 24 डिग्री Cool मोड पर जांचें।',
        },
      },
    ],
  },

  WASHER_OE_DRAIN: {
    guideId: 'WASHER_OE_DRAIN',
    scene: 'laundry',
    applianceKind: 'washer',
    title: {
      en: 'Washer Drain Filter & Hose Checks (OE)',
      hi: 'वॉशर Drain Filter व पाइप जांच (OE)',
    },
    safetyBoundaryNote: {
      en: 'Safety Stop: Do not tilt the drum sharply or open the bottom drain pump motor wiring. If water still refuses to drain after step 5, book a verified Pro.',
      hi: 'सुरक्षा सीमा: मशीन को ज़्यादा न झुकाएं और अंदरूनी पंप मोटर या तारों को न खोलें। स्टेप 5 के बाद भी पानी न निकले तो Pro बुक करें।',
    },
    videoSearchQuery: 'front load washing machine clean coin trap drain filter OE error',
    steps: [
      {
        stage: 1,
        visualKey: 'power-off',
        cue: {
          en: '1. Unplug machine from wall',
          hi: '1. मशीन का Plug दीवार से निकालें',
        },
        speech: {
          en: 'First, switch off and unplug the washing machine from the wall socket.',
          hi: 'सबसे पहले वॉशिंग मशीन बंद करें और दीवार के सॉकेट से Plug निकाल दें।',
        },
      },
      {
        stage: 1,
        visualKey: 'open-flap',
        cue: {
          en: '2. Bowl under bottom-front flap',
          hi: '2. नीचे आगे के Flap के नीचे कटोरा रखें',
        },
        speech: {
          en: 'Place a shallow bowl or towel under the small bottom-front flap and open the flap.',
          hi: 'मशीन के नीचे आगे की तरफ छोटे Flap के नीचे एक कटोरा और कपड़ा रखें, फिर Flap खोलें।',
        },
      },
      {
        stage: 1,
        visualKey: 'clean-trap',
        cue: {
          en: '3. Unscrew cap & clear lint/coins',
          hi: '3. Cap खोलकर सिक्के व कचरा निकालें',
        },
        speech: {
          en: 'Slowly turn the round filter cap anti-clockwise to drain water, then pull out lint, hair, or coins.',
          hi: 'गोल Filter Cap को धीरे से घुमाकर खोलें, पानी निकलने दें, और फंसे हुए सिक्के या धागे साफ करें।',
        },
      },
      {
        stage: 2,
        visualKey: 'drain-pipe',
        cue: {
          en: '4. Straighten rear drain hose & wall outlet',
          hi: '4. पीछे का Drain पाइप और नाली जांचें',
        },
        speech: {
          en: 'If it still shows OE, pull the machine slightly forward while unplugged to straighten any crushed kinks in the rear drain hose and clear soap sludge at the sink/floor drain tip.',
          hi: 'अगर फिर भी OE दिखे, तो Plug निकाले हुए मशीन के पीछे का Drain पाइप देखें कि कहीं दब या मुड़ तो नहीं रहा और नाली के मुंह का कचरा साफ़ करें।',
        },
      },
      {
        stage: 2,
        visualKey: 'reinstall',
        cue: {
          en: '5. Tighten cap & run Drain/Spin test',
          hi: '5. Cap कसकर Drain/Spin चलाएं',
        },
        speech: {
          en: 'Screw the filter cap back tightly, plug the machine in, and run a 5-minute Drain/Spin test.',
          hi: 'Filter Cap को कसकर वापस लगाएं, Plug जोड़ें और 5 मिनट का Drain Spin चलाकर जांचें।',
        },
      },
    ],
  },

  WASHER_UE_BALANCE: {
    guideId: 'WASHER_UE_BALANCE',
    scene: 'laundry',
    applianceKind: 'washer',
    title: {
      en: 'Washer Drum Balance (UE Quick Fix)',
      hi: 'वॉशर Drum Balance (UE आसान जांच)',
    },
    safetyBoundaryNote: {
      en: 'Safety Stop: Do not dismantle the outer cabinet or suspension shock absorbers. If the drum still bangs loudly when balanced, book a verified Pro.',
      hi: 'सुरक्षा सीमा: मशीन की बॉडी या अंदर के शॉक एब्जॉर्बर न खोलें। कपड़े बराबर रखने के बाद भी तेज़ आवाज़ आए तो Pro बुक करें।',
    },
    videoSearchQuery: 'washing machine UE unbalanced load error spin vibration fix',
    steps: [
      {
        stage: 1,
        visualKey: 'power-off',
        cue: {
          en: '1. Pause cycle & unplug',
          hi: '1. मशीन रोकें और Plug निकालें',
        },
        speech: {
          en: 'Pause the washing machine, wait for the door to unlock, and unplug it from the wall.',
          hi: 'वॉशिंग मशीन को Pause करें, दरवाज़ा अनलॉक होने दें और दीवार से Plug निकाल दें।',
        },
      },
      {
        stage: 1,
        visualKey: 'balance-drum',
        cue: {
          en: '2. Untangle & spread clothes evenly',
          hi: '2. उलझे कपड़े Drum में बराबर फैलाएं',
        },
        speech: {
          en: 'Open the drum and untangle heavy blankets or jeans so the load sits evenly around the drum.',
          hi: 'Drum खोलें और भारी जींस या चादरों को सुलझाकर Drum में चारों तरफ बराबर फैला दें।',
        },
      },
      {
        stage: 1,
        visualKey: 'level-feet',
        cue: {
          en: '3. Check 4 feet flat & run Spin test',
          hi: '3. चारों पैर समतल जांचकर Spin चलाएं',
        },
        speech: {
          en: 'Verify all four rubber feet sit firmly on the floor without wobbling, shut the door, and run a Spin test.',
          hi: 'नीचे के चारों रबर पैर फ़र्श पर मज़बूती से टिके हैं जांचें, दरवाज़ा बंद कर Spin टेस्ट चलाएं।',
        },
      },
    ],
  },

  FRIDGE_COOLING_SEAL: {
    guideId: 'FRIDGE_COOLING_SEAL',
    scene: 'kitchen',
    applianceKind: 'fridge',
    title: {
      en: 'Refrigerator Cooling, Seal & Vent Checks',
      hi: 'फ़्रिज Cooling, सील और वेंट जांच',
    },
    safetyBoundaryNote: {
      en: 'Safety Stop: Never scrape freezer frost with knives or open the rear compressor/relay box. If cooling fails after step 5, book a verified Pro.',
      hi: 'सुरक्षा सीमा: बर्फ़ निकालने के लिए कभी चाकू/नुकीली चीज़ इस्तेमाल न करें और पीछे का कंप्रेसर बॉक्स न खोलें। स्टेप 5 के बाद भी ठंडक न हो तो Pro बुक करें।',
    },
    videoSearchQuery: 'refrigerator not cooling check door gasket seal thermostat air vents',
    steps: [
      {
        stage: 1,
        visualKey: 'dial-check',
        cue: {
          en: '1. Check plug & cooling dial',
          hi: '1. Plug और Cooling डायल जांचें',
        },
        speech: {
          en: 'Check that the wall plug is tight and set the inside cooling dial to medium or recommended cool.',
          hi: 'जांचें कि फ़्रिज का Plug सही से लगा है और अंदर का Cooling डायल मीडियम पर सेट है।',
        },
      },
      {
        stage: 1,
        visualKey: 'gasket-seal',
        cue: {
          en: '2. Wipe door rubber gasket seal',
          hi: '2. दरवाज़े की रबर सील साफ करें',
        },
        speech: {
          en: 'Wipe the magnetic rubber door gasket with warm soapy cloth so the door seals tightly with no gaps.',
          hi: 'दरवाज़े की रबर पट्टी को गीले कपड़े से पोंछकर साफ करें ताकि दरवाज़ा बिना गैप के कसकर बंद हो।',
        },
      },
      {
        stage: 1,
        visualKey: 'air-vents',
        cue: {
          en: '3. Unblock interior cold air vents',
          hi: '3. अंदर के हवा के Vent खाली रखें',
        },
        speech: {
          en: 'Move tall containers away from the rear air vents inside the fridge so cold air circulates evenly.',
          hi: 'फ़्रिज के अंदर पीछे लगे हवा के Vent के सामने से बड़े डिब्बे हटा दें ताकि ठंडी हवा घूम सके।',
        },
      },
      {
        stage: 2,
        visualKey: 'rear-clearance',
        cue: {
          en: '4. Unplug & check 4-inch rear air clearance',
          hi: '4. Plug निकालकर पीछे 4 इंच हवा की जगह देखें',
        },
        speech: {
          en: 'Unplug briefly and pull the fridge slightly forward so at least 3 to 4 inches of space stays open behind it, then gently brush dust off outer vents.',
          hi: 'सुरक्षित रूप से Plug निकालें और देखें कि फ़्रिज की दीवार से कम से कम 3 से 4 इंच दूरी है; बाहरी जाली की धूल ब्रश से झाड़ दें।',
        },
      },
      {
        stage: 2,
        visualKey: 'reinstall',
        cue: {
          en: '5. Defrost ice naturally & test 2 hrs',
          hi: '5. बर्फ़ अपने-आप पिघलने दें व 2 घंटे जांचें',
        },
        speech: {
          en: 'If heavy frost blocked airflow, let ice melt naturally with doors open—never use sharp tools—then keep shut for 2 hours and check cooling.',
          hi: 'अगर ज़्यादा बर्फ़ जमी हो तो दरवाज़ा खोलकर अपने-आप पिघलने दें (चाकू न लगाएं), फिर 2 घंटे बंद रखकर Cooling जांचें।',
        },
      },
    ],
  },

  UNIVERSAL_SAFE_CHECK: {
    guideId: 'UNIVERSAL_SAFE_CHECK',
    scene: 'utility',
    applianceKind: 'generic',
    title: {
      en: 'Safe Home Troubleshooting Checks',
      hi: 'सुरक्षित होम जांच स्टेप्स',
    },
    safetyBoundaryNote: {
      en: 'Safety Stop: Do not open sealed electrical covers, touch wet switches, or bypass a tripping breaker. If the problem continues, book a verified Pro.',
      hi: 'सुरक्षा सीमा: सील किए हुए बिजली पैनल न खोलें और बार-बार गिरने वाली MCB को जबरदस्ती चालू न करें। समस्या बने रहे तो Pro बुक करें।',
    },
    videoSearchQuery: 'home appliance safe basic troubleshooting check',
    steps: [
      {
        stage: 1,
        visualKey: 'power-off',
        cue: {
          en: '1. Switch off power & MCB first',
          hi: '1. पहले Power और MCB बंद करें',
        },
        speech: {
          en: 'Always turn off the wall switch and MCB before inspecting any external cover or plug.',
          hi: 'किसी भी बाहरी हिस्से या Plug को छूने से पहले दीवार का स्विच और MCB हमेशा बंद करें।',
        },
      },
      {
        stage: 1,
        visualKey: 'open-cover',
        cue: {
          en: '2. Clean outer mesh or dust filter',
          hi: '2. बाहरी जाली या Filter साफ करें',
        },
        speech: {
          en: 'Check visible dust filters, cords, and hoses without opening any sealed electrical panels.',
          hi: 'बिना किसी सील किए हुए बिजली पैनल को खोले, बाहरी Filter, तार और पाइप की जांच करें।',
        },
      },
      {
        stage: 1,
        visualKey: 'reinstall',
        cue: {
          en: '3. Turn MCB on & test after 5 min',
          hi: '3. 5 मिनट बाद चालू कर जांचें',
        },
        speech: {
          en: 'Wait 5 minutes, switch the wall breaker back on, and test whether the appliance runs normally.',
          hi: '5 मिनट प्रतीक्षा करें, स्विच चालू करें और देखें कि उपकरण सही चल रहा है या नहीं।',
        },
      },
    ],
  },

  PRO_SAFETY_SCENE: {
    guideId: 'PRO_SAFETY_SCENE',
    scene: 'utility',
    applianceKind: 'warning',
    title: {
      en: 'Safety First — Technician Required',
      hi: 'सुरक्षा चेतावनी — टेक्नीशियन ज़रूरी',
    },
    safetyBoundaryNote: {
      en: 'High Safety Risk: This symptom indicates live electrical, water-near-wiring, gas/refrigerant, or sealed-component risk. Keep the breaker OFF and book a verified Pro.',
      hi: 'उच्च सुरक्षा ख़तरा: इस समस्या में बिजली के झटके, गैस/रेफ़्रिजरेंट रिसाव या अंदरूनी हिस्से का ख़तरा है। कृपया MCB बंद रखें और नीचे से Pro बुक करें।',
    },
    videoSearchQuery: '',
    steps: [
      {
        stage: 1,
        visualKey: 'power-off',
        cue: {
          en: '1. Switch off main MCB immediately',
          hi: '1. तुरंत मुख्य MCB बंद करें',
        },
        speech: {
          en: 'Do not touch wet switches or open internal panels. Turn off the dedicated MCB breaker right away.',
          hi: 'गीले स्विच को न छुएं और अंदरूनी पैनल न खोलें। तुरंत मुख्य MCB बंद कर दें।',
        },
      },
      {
        stage: 1,
        visualKey: 'safety-wait',
        cue: {
          en: '2. Keep clear & book a verified Pro',
          hi: '2. सुरक्षित दूरी रखें और Pro बुक करें',
        },
        speech: {
          en: 'Keep children and water away from the appliance, and book a verified technician below.',
          hi: 'उपकरण से सुरक्षित दूरी बनाए रखें और नीचे से प्रमाणित टेक्नीशियन बुक करें।',
        },
      },
    ],
  },
}

export function resolveDiyGuide({
  applianceType = '',
  symptomDescription = '',
  diyEligible = true,
  customSteps = [],
  language = 'en',
}) {
  const lang = language === 'hi' ? 'hi' : 'en'
  const text = `${applianceType} ${symptomDescription}`.toLowerCase()

  let template = GUIDE_CATALOG.UNIVERSAL_SAFE_CHECK
  if (!diyEligible) {
    template = GUIDE_CATALOG.PRO_SAFETY_SCENE
  } else if (
    /\boe\b/.test(text) ||
    text.includes('coin trap') ||
    text.includes('not draining') ||
    text.includes('water standing') ||
    text.includes('पानी बाहर नहीं')
  ) {
    template = GUIDE_CATALOG.WASHER_OE_DRAIN
  } else if (
    /\bue\b/.test(text) ||
    text.includes('unbalanced') ||
    text.includes('vibrat') ||
    text.includes('shaking') ||
    text.includes('हिल रही')
  ) {
    template = GUIDE_CATALOG.WASHER_UE_BALANCE
  } else if (/\b(ac|hvac|split ac|air conditioner)\b/.test(text) || text.includes('स्प्लिट')) {
    template = GUIDE_CATALOG.AC_FILTER_CLEAN
  } else if (text.includes('fridge') || text.includes('refrigerator') || text.includes('freezer') || text.includes('फ़्रिज')) {
    template = GUIDE_CATALOG.FRIDGE_COOLING_SEAL
  }

  let steps
  if (template.guideId === 'UNIVERSAL_SAFE_CHECK' && customSteps.length > 0) {
    // Work-based dynamic guide directly driven by AI customSteps
    steps = customSteps.map((textStep, idx) => {
      const base = template.steps[idx]
      const visualKey = base?.visualKey || (idx === 0 ? 'power-off' : idx === customSteps.length - 1 ? 'reinstall' : 'open-cover')
      return {
        stage: idx < 3 ? 1 : 2,
        visualKey,
        cue: `${idx + 1}. ${textStep.slice(0, 44)}${textStep.length > 44 ? '…' : ''}`,
        speech: textStep,
        speechByLang: { en: textStep, hi: textStep },
      }
    })
  } else {
    steps = template.steps.map((s, idx) => {
      const localizedSpeech = s.speech[lang] || s.speech.en
      const cue = s.cue[lang] || s.cue.en
      return {
        stage: s.stage || (idx < 3 ? 1 : 2),
        visualKey: s.visualKey,
        cue,
        speech: localizedSpeech,
        speechByLang: {
          en: s.speech.en,
          hi: s.speech.hi,
        },
      }
    })
  }

  return {
    guideId: template.guideId,
    scene: template.scene,
    applianceKind: template.applianceKind,
    title: template.title[lang] || template.title.en,
    safetyBoundaryNote:
      template.safetyBoundaryNote?.[lang] || template.safetyBoundaryNote?.en || '',
    videoSearchQuery: template.videoSearchQuery,
    steps,
  }
}
