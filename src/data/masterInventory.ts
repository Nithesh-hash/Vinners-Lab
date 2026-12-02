import type { Component, ComponentVerificationStatus } from '@/types';

export interface MasterInventoryItem {
  id: string;
  code: string;
  name: string;
  category: string;
  storageLocation: string;
  description: string;
  specifications: Record<string, string>;
  applications?: string[];
  operatingVoltage?: string;
  outputType?: string;
  communicationInterface?: string;
  compatibility?: string;
  totalQuantity: number | null;
  availableQuantity: number | null;
  issuedQuantity: number;
  lowStockThreshold: number;
  imageUrl: string;
  active: boolean;
  verificationStatus: ComponentVerificationStatus;
  verificationNote?: string;
  quantityBreakdown?: string;
}

export const MASTER_COMPONENT_CATEGORIES = [
  'Microcontrollers',
  'Communication Modules',
  'Communication Components',
  'Display Modules',
  'Motor and Power Control',
  'Motors and Actuators',
  'Sensors',
  'Biomedical Sensors',
  'Gas Sensors',
  'Temperature Sensors',
  'Environmental Sensors',
  'Optical Sensors',
  'Distance Sensors',
  'Motion Sensors',
  'Wireless Communication',
  'Communication and Navigation',
  'Interface Modules',
  'Analog Interface Modules',
  'Camera and Vision Modules',
  'Sound and Alert Modules',
  'Input Components',
] as const;

export const VERIFICATION_STATUS_META: Record<
  ComponentVerificationStatus,
  { label: string; badgeClass: string }
> = {
  verified: {
    label: 'Verified',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  provisional_sum: {
    label: 'Confirm Combined Qty',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  crossed_out: {
    label: 'Crossed Out — Inactive',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  quantity_missing: {
    label: 'Quantity Missing',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-200',
  },
  pending_confirmation: {
    label: 'Confirm Name & Qty',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  needs_spec_verification: {
    label: 'Verify Exact IC Model',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  needs_unit_verification: {
    label: 'Verify Unit / Pack',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
};

export function isComponentActive(comp: Pick<Component, 'isArchived' | 'active'>): boolean {
  return !comp.isArchived && comp.active !== false;
}

export function hasMissingQuantity(
  comp: Pick<Component, 'totalQuantity' | 'availableQuantity' | 'verificationStatus'>
): boolean {
  return (
    comp.verificationStatus === 'quantity_missing' ||
    comp.totalQuantity === null ||
    comp.totalQuantity === undefined ||
    comp.availableQuantity === null ||
    comp.availableQuantity === undefined
  );
}

function defaultThreshold(qty: number | null): number {
  if (qty === null) return 2;
  if (qty <= 2) return 1;
  return Math.min(5, Math.max(1, Math.floor(qty * 0.2)));
}

function entry(
  id: string,
  name: string,
  category: string,
  storageLocation: string,
  qty: number | null,
  description: string,
  specifications: Record<string, string>,
  opts: {
    active?: boolean;
    verificationStatus?: ComponentVerificationStatus;
    verificationNote?: string;
    quantityBreakdown?: string;
    applications?: string[];
    operatingVoltage?: string;
    outputType?: string;
    communicationInterface?: string;
    compatibility?: string;
  } = {}
): MasterInventoryItem {
  return {
    id,
    code: id,
    name,
    category,
    storageLocation,
    description,
    specifications,
    applications: opts.applications,
    operatingVoltage: opts.operatingVoltage,
    outputType: opts.outputType,
    communicationInterface: opts.communicationInterface,
    compatibility: opts.compatibility,
    totalQuantity: qty,
    availableQuantity: qty,
    issuedQuantity: 0,
    lowStockThreshold: defaultThreshold(qty),
    imageUrl: `/components/${id}.jpg`,
    active: opts.active ?? true,
    verificationStatus: opts.verificationStatus ?? 'verified',
    verificationNote: opts.verificationNote,
    quantityBreakdown: opts.quantityBreakdown,
  };
}

/**
 * Vinner Lab Master Inventory Catalogue: C011-C056 original slots + C057-C063 additions.
 * C001-C010 are reserved for pending additions; new admin additions increment from C064+.
 */
export const MASTER_INVENTORY: MasterInventoryItem[] = [
  // MICROCONTROLLERS AND DEVELOPMENT BOARDS
  entry(
    'C011',
    'ESP8266 NodeMCU Wi-Fi Development Board',
    'Microcontrollers',
    'Rack-MIC',
    5,
    'Compact Wi-Fi-enabled development board based on the ESP8266 microcontroller, designed for IoT applications, wireless communication and embedded automation projects.',
    {
      Microcontroller: 'ESP8266',
      'Operating frequency': 'Up to 160 MHz',
      'Wireless connectivity': '2.4 GHz Wi-Fi',
      'Logic voltage': '3.3V',
      GPIO: 'Multiple programmable GPIO pins',
      Programming: 'Arduino IDE and compatible development environments',
    },
    {
      applications: ['IoT applications', 'Wireless communication', 'Embedded automation projects'],
      operatingVoltage: '3.3V logic',
      communicationInterface: '2.4 GHz Wi-Fi, GPIO, UART/SPI/I2C',
      compatibility: 'Arduino IDE and compatible development environments',
    }
  ),
  entry(
    'C012',
    'Arduino Ethernet Shield',
    'Communication Modules',
    'Rack-COM',
    12,
    'Ethernet expansion board that enables Arduino-compatible microcontrollers to communicate over wired networks and exchange data with internet-connected devices.',
    {
      'Network interface': 'Ethernet',
      Communication: 'SPI',
      'Network speed': '10/100 Mbps, depending on controller',
      Connectivity: 'RJ45 Ethernet port',
      Compatibility: 'Arduino UNO and compatible boards',
      Controller: 'Verify the actual shield variant',
    },
    {
      quantityBreakdown: '10 + 2',
      verificationNote: 'Updated total from latest handwritten inventory (10 + 2 = 12). Verify exact controller variant.',
      applications: ['Wired network communication', 'Internet-connected Arduino prototypes'],
      communicationInterface: 'SPI / RJ45 Ethernet (10/100 Mbps)',
      compatibility: 'Arduino UNO and compatible boards',
    }
  ),
  entry(
    'C013',
    'W5100 Ethernet Shield',
    'Communication Modules',
    'Rack-COM',
    11,
    'Ethernet interface shield based on the W5100 controller for wired network connectivity.',
    {
      Controller: 'W5100',
      Communication: 'SPI',
      Ethernet: '10/100 Mbps',
      Connector: 'RJ45',
    },
    {
      active: false,
      verificationStatus: 'crossed_out',
      verificationNote: 'Crossed out in original inventory — confirm physical stock before activating.',
      applications: ['Wired Ethernet connectivity for Arduino systems'],
      communicationInterface: 'SPI / RJ45 Ethernet (10/100 Mbps)',
      compatibility: 'Arduino UNO and compatible boards',
    }
  ),
  entry(
    'C014',
    'HR911105A Ethernet Connector / Module',
    'Communication Components',
    'Rack-COM',
    1,
    'Ethernet magnetic RJ45 connector commonly used in wired network interface hardware.',
    {
      Component: 'HR911105A',
      Interface: 'Ethernet RJ45 magnetic connector',
      Application: 'Network interface hardware',
      Note: 'Verify physical component before listing',
    },
    {
      active: false,
      verificationStatus: 'crossed_out',
      verificationNote: 'Crossed out in original inventory & quantity (1) uncertain — verify physical component before activating.',
      applications: ['Network interface hardware'],
      communicationInterface: 'Ethernet RJ45 magnetic connector',
    }
  ),
  entry(
    'C015',
    'ESP32 Development Board',
    'Microcontrollers',
    'Rack-MIC',
    4,
    'Powerful Wi-Fi and Bluetooth-enabled development board suitable for IoT, robotics, automation and wireless embedded applications.',
    {
      Microcontroller: 'ESP32 family',
      Processor: 'Dual-core architecture on common ESP32 variants',
      Wireless: 'Wi-Fi and Bluetooth',
      'Logic voltage': '3.3V',
      Interfaces: 'GPIO, ADC, PWM, SPI, I2C and UART',
      Programming: 'Arduino IDE and ESP-IDF',
    },
    {
      applications: ['IoT systems', 'Robotics', 'Automation and wireless embedded applications'],
      operatingVoltage: '3.3V logic',
      communicationInterface: 'Wi-Fi, Bluetooth, GPIO, ADC, PWM, SPI, I2C, UART',
      compatibility: 'Arduino IDE and ESP-IDF',
    }
  ),
  entry(
    'C016',
    'Arduino UNO R3 SMD Microcontroller Board',
    'Microcontrollers',
    'Rack-MIC',
    35,
    'ATmega328P-based development board widely used for electronics learning, embedded programming, sensor interfacing and automation projects.',
    {
      Microcontroller: 'ATmega328P SMD',
      'Operating voltage': '5V',
      'Clock frequency': '16 MHz',
      'Digital I/O': '14 pins',
      'Analog inputs': '6',
      Communication: 'UART, SPI and I2C',
      'USB interface': 'USB programming interface',
    },
    {
      verificationStatus: 'pending_confirmation',
      quantityBreakdown: '35 verified + 6 + unspecified',
      verificationNote: '35 verified units in stock; latest handwritten sheet records additional "6 + ___" (written next to C014) — verify physical count before updating total.',
      applications: ['Electronics learning', 'Embedded programming', 'Sensor interfacing', 'Automation projects'],
      operatingVoltage: '5V',
      communicationInterface: 'UART, SPI, I2C, USB',
      compatibility: 'Arduino IDE and standard UNO shields',
    }
  ),
  entry(
    'C021',
    'Arduino Nano R3 Board',
    'Microcontrollers',
    'Rack-MIC',
    30,
    'Compact Arduino-compatible development board designed for space-constrained embedded systems, robotics and sensor-based applications.',
    {
      Microcontroller: 'ATmega328P',
      'Operating voltage': '5V',
      'Clock frequency': '16 MHz',
      'Digital I/O': '14 pins',
      'Analog inputs': '8',
      Communication: 'UART, SPI and I2C',
      'Form factor': 'Compact breadboard-friendly form factor',
    },
    {
      verificationStatus: 'pending_confirmation',
      verificationNote: 'ID conflict: C021 is established for Arduino Nano R3 Board (30 units), while the latest handwritten sheet wrote C021 next to Motion Sensor (6 + 24 = 30, staged at C063). Confirm ID assignment.',
      applications: ['Space-constrained embedded systems', 'Robotics', 'Sensor-based applications'],
      operatingVoltage: '5V',
      communicationInterface: 'UART, SPI, I2C',
      compatibility: 'Arduino IDE and breadboard prototypes',
    }
  ),

  // DISPLAY MODULES
  entry(
    'C017',
    'I2C LCD Serial Interface Adapter Module',
    'Display Modules',
    'Rack-DIS',
    62,
    'I2C backpack adapter that simplifies LCD interfacing by reducing the number of microcontroller pins required to control a character display.',
    {
      Controller: 'Commonly PCF8574',
      Interface: 'I2C',
      Supply: 'Commonly 5V',
      Address: 'Commonly 0x27 or 0x3F',
      'LCD compatibility': 'Depends on backpack and display',
      Connections: 'VCC, GND, SDA and SCL',
    },
    {
      quantityBreakdown: '61 + 1',
      verificationNote: 'Updated total from latest handwritten inventory (61 + 1 = 62).',
      applications: ['Pin-saving LCD interfacing for microcontrollers'],
      operatingVoltage: 'Commonly 5V',
      communicationInterface: 'I2C (VCC, GND, SDA, SCL)',
      compatibility: '16x2 / 20x4 character LCD modules (depends on backpack and display)',
    }
  ),
  entry(
    'C025',
    'LCD Display Module (16×2 Character)',
    'Display Modules',
    'Rack-DIS',
    76,
    'Character-based LCD display capable of showing two lines of alphanumeric information. Suitable for embedded monitoring, menu systems and sensor output.',
    {
      'Display format': '16 columns × 2 rows',
      'Common controller': 'HD44780-compatible',
      Interface: 'Parallel 4-bit or 8-bit',
      'Operating voltage': 'Commonly 5V',
      'Display type': 'Character display',
      'Adapter support': 'Optional I2C adapter support',
    },
    {
      quantityBreakdown: '74 + 2',
      verificationNote: 'Updated total from latest handwritten inventory (74 + 2 = 76).',
      applications: ['Embedded monitoring', 'Menu systems', 'Sensor output readouts'],
      operatingVoltage: 'Commonly 5V',
      communicationInterface: 'Parallel 4-bit / 8-bit (optional I2C adapter)',
      compatibility: '5V microcontrollers (Arduino, etc.)',
    }
  ),
  entry(
    'C026',
    '0.96-Inch OLED Display Module',
    'Display Modules',
    'Rack-DIS',
    8,
    'Small OLED display designed to present sensor readings, device status and graphical information in compact embedded projects.',
    {
      'Screen size': '0.96 inch',
      'Common resolution': '128 × 64 pixels',
      'Display technology': 'OLED',
      'Common controller': 'SSD1306',
      Interface: 'Commonly I2C',
      Supply: 'Depends on module, commonly 3.3–5V',
    },
    {
      applications: ['Sensor readings', 'Device status readouts', 'Compact graphical UIs'],
      operatingVoltage: 'Commonly 3.3–5V (module-dependent)',
      communicationInterface: 'Commonly I2C',
      compatibility: 'Arduino, ESP32, ESP8266 and SSD1306 libraries',
    }
  ),
  entry(
    'C055',
    '0.96-Inch 128×64 I2C OLED Display',
    'Display Modules',
    'Rack-DIS',
    9,
    'Compact 128×64 OLED screen with an I2C communication interface for displaying text, icons and sensor information.',
    {
      'Screen size': '0.96 inch',
      Resolution: '128 × 64',
      Interface: 'I2C',
      Controller: 'Commonly SSD1306',
      Display: 'Monochrome OLED',
      Supply: 'Verify board variant',
    },
    {
      applications: ['Text, icon and real-time sensor dashboards'],
      communicationInterface: 'I2C',
      compatibility: 'Microcontrollers supporting I2C and SSD1306',
    }
  ),
  entry(
    'C056',
    '0.96-Inch OLED Display',
    'Display Modules',
    'Rack-DIS',
    11,
    'Compact OLED display module for embedded interfaces, real-time sensor readings and microcontroller-based information systems.',
    {
      'Screen size': '0.96 inch',
      'Common resolution': '128 × 64',
      'Display technology': 'OLED',
      'Common controller': 'SSD1306',
      Interface: 'Verify I2C or SPI variant',
      Supply: 'Verify module variant',
    },
    {
      applications: ['Embedded interfaces', 'Real-time sensor readings'],
      communicationInterface: 'I2C or SPI (verify variant)',
      compatibility: 'Arduino, ESP32 and embedded MCUs',
    }
  ),

  // MOTOR CONTROL AND ACTUATORS
  entry(
    'C018',
    '1-Channel 5V Relay Module',
    'Motor and Power Control',
    'Rack-MTR',
    36,
    'Electrically controlled switching module that allows a low-voltage microcontroller to control an external electrical load through an isolated relay circuit.',
    {
      Channels: '1',
      'Relay coil voltage': '5V',
      Control: 'Digital input',
      Terminals: 'COM, NO and NC',
      'Load rating': 'Verify printed relay rating',
      Application: 'Automation and electrical switching',
    },
    {
      quantityBreakdown: '10 + 1 + 25',
      verificationNote: 'Updated total from latest handwritten inventory (10 + 1 + 25 = 36).',
      applications: ['Automation', 'Electrical load switching'],
      operatingVoltage: '5V coil',
      communicationInterface: 'Digital GPIO trigger',
      compatibility: 'Arduino and 5V logic controllers',
    }
  ),
  entry(
    'C019',
    'L298N Dual H-Bridge Motor Driver Module',
    'Motor and Power Control',
    'Rack-MTR',
    33,
    'Dual H-bridge motor driver used to control the speed and direction of two DC motors or one bipolar stepper motor using a microcontroller.',
    {
      'Driver IC': 'L298N',
      'Motor channels': '2 DC motors',
      'Motor supply': 'Commonly 5–35V',
      'Logic supply': '5V',
      Control: 'Direction and PWM',
      'Current rating': 'Depends on cooling and operating conditions',
    },
    {
      quantityBreakdown: '10 + 18 + 5',
      verificationNote: 'Updated total from latest handwritten inventory (10 + 18 + 5 = 33; written next to C017 on add-on sheet, mapped to C019).',
      applications: ['Dual DC motor speed & direction control', 'Bipolar stepper motor driving', 'Wheeled robotics'],
      operatingVoltage: '5V logic / commonly 5–35V motor supply',
      communicationInterface: 'Digital direction + PWM',
      compatibility: 'Arduino, ESP32 and standard DC/stepper motors',
    }
  ),
  entry(
    'C027',
    'SimonK 30A ESC (Electronic Speed Controller)',
    'Motor and Power Control',
    'Rack-MTR',
    38,
    'Electronic speed controller designed to regulate the rotational speed of brushless motors used in RC aircraft, drones and robotics.',
    {
      'Controller type': 'ESC',
      Firmware: 'SimonK',
      'Current rating': '30A',
      'Motor compatibility': 'Brushless DC motors',
      Input: 'RC throttle signal',
      'Battery compatibility': 'Verify supported cell count and voltage',
    },
    {
      applications: ['RC aircraft', 'Drones / multirotors', 'Brushless robotics'],
      communicationInterface: 'RC PWM throttle signal',
      compatibility: 'Brushless DC motors',
    }
  ),
  entry(
    'C028',
    'TowerPro SG90 9g Micro Servo Motor',
    'Motors and Actuators',
    'Rack-MTR',
    53,
    'Lightweight micro servo motor used for precise angular positioning in robotics, mechanical prototypes and automation systems.',
    {
      Model: 'SG90',
      Weight: 'Approximately 9g',
      'Operating voltage': 'Commonly 4.8–6V',
      Movement: 'Approximately 180 degrees, depending on version',
      Control: 'PWM',
      Application: 'Robotics and position control',
    },
    {
      applications: ['Robotics', 'Mechanical prototypes', 'Angular position control'],
      operatingVoltage: 'Commonly 4.8–6V',
      communicationInterface: 'PWM servo signal',
      compatibility: 'Arduino Servo library and standard RC receivers',
    }
  ),
  entry(
    'C029',
    'TowerPro MG996R Digital High-Torque Servo',
    'Motors and Actuators',
    'Rack-MTR',
    18,
    'High-torque digital servo motor designed for robotic joints, mechanical linkages and applications requiring stronger rotational movement.',
    {
      Model: 'MG996R',
      Type: 'Digital servo',
      'Operating voltage': 'Commonly 4.8–7.2V',
      Torque: 'Approximately 9–11 kg·cm depending on voltage and version',
      Control: 'PWM',
      Movement: 'Approximately 180 degrees, depending on version',
    },
    {
      applications: ['Robotic joints', 'Mechanical linkages', 'High-torque actuation'],
      operatingVoltage: 'Commonly 4.8–7.2V',
      communicationInterface: 'PWM servo signal',
      compatibility: 'Arduino Servo library and RC servo controllers',
    }
  ),
  entry(
    'C030',
    'SimonK 30A Brushless ESC',
    'Motor and Power Control',
    'Rack-MTR',
    30,
    'Brushless motor speed controller that regulates motor operation based on throttle signals in drone, RC and robotics applications.',
    {
      'Current rating': '30A',
      Controller: 'Electronic speed controller',
      Firmware: 'SimonK, if confirmed',
      Motor: 'Brushless DC',
      Input: 'RC throttle signal',
      'Battery compatibility': 'Verify model',
    },
    {
      applications: ['Drones', 'RC vehicles', 'Brushless robotics'],
      communicationInterface: 'RC PWM throttle signal',
      compatibility: 'Brushless DC motors',
    }
  ),
  entry(
    'C032',
    'Dual-Shaft BO DC Gear Motor',
    'Motors and Actuators',
    'Rack-MTR',
    null,
    'Compact geared DC motor featuring an output shaft on both sides, suitable for small robotic vehicles, drive mechanisms and educational robotics.',
    {
      'Motor type': 'Brushed DC gear motor',
      Shaft: 'Dual-sided output',
      Gearbox: 'Reduction gearbox',
      'Supply voltage': 'Verify motor label',
      'RPM and torque': 'Verify motor variant',
      Application: 'Mobile robotics',
    },
    {
      active: false,
      verificationStatus: 'quantity_missing',
      verificationNote: 'Quantity not specified in source sheet — verify physical stock count before activating.',
      applications: ['Small robotic vehicles', 'Drive mechanisms', 'Educational robotics'],
      compatibility: 'L298N / dual H-bridge motor drivers',
    }
  ),
  entry(
    'C046',
    'Mini Brushed DC Motor',
    'Motors and Actuators',
    'Rack-MTR',
    32,
    'Small brushed DC motor used for basic rotational movement in electronics experiments, miniature robotics and prototype mechanisms.',
    {
      'Motor type': 'Brushed DC',
      'Supply voltage': 'Verify motor rating',
      Direction: 'Reversible by polarity',
      Speed: 'Depends on voltage and load',
      Control: 'Motor driver or switching circuit',
    },
    {
      applications: ['Electronics experiments', 'Miniature robotics', 'Prototype mechanisms'],
      compatibility: 'DC motor drivers and transistor/relay switching circuits',
    }
  ),

  // SENSORS
  entry(
    'C020',
    'MQ-Series Gas Sensor Module',
    'Gas Sensors',
    'Rack-GAS',
    106,
    'MQ-series gas detection breakout module used for sensing target gases, smoke, or air-quality changes in safety monitoring and embedded prototypes. Verify exact MQ sensing element on physical units.',
    {
      'Sensor family': 'MQ-series (verify exact model, e.g. MQ-2 / MQ-135)',
      'Exact IC / Model': 'VERIFY BEFORE LOCKING MODEL SPECS',
      Output: 'Analog and digital, depending on module',
      'Heater supply': 'Commonly 5V',
      Sensitivity: 'Adjustable potentiometer on common breakout boards',
      Calibration: 'Requires warm-up and calibration',
    },
    {
      verificationStatus: 'needs_spec_verification',
      quantityBreakdown: '39 + 10 + 10 + 5 + 2 + 11 + 11 + 2 + 16',
      verificationNote: 'Consolidated stock = 106 units (39+10+10+5+2+11+11+2+16; handwritten sheet wrote C018, mapped to C020). Verify exact MQ sensor model(s).',
      applications: ['Safety monitoring', 'Gas leak detection', 'Air-quality and smoke alerts'],
      operatingVoltage: 'Commonly 5V heater supply',
      outputType: 'Analog voltage & Digital threshold',
      communicationInterface: 'Analog (A0) and/or Digital (D0)',
      compatibility: 'Arduino, ESP32 and 5V/ADC-capable microcontrollers',
    }
  ),
  entry(
    'C022',
    'DS18B20 Waterproof Digital Temperature Sensor',
    'Temperature Sensors',
    'Rack-TMP',
    43,
    'Waterproof digital temperature sensor designed for measuring temperature in liquid environments, outdoor systems and embedded monitoring applications.',
    {
      Sensor: 'DS18B20',
      'Measurement range': '-55°C to +125°C',
      Accuracy: '±0.5°C from -10°C to +85°C',
      Interface: '1-Wire',
      Resolution: '9–12 bits',
      Supply: '3.0–5.5V',
    },
    {
      quantityBreakdown: '15 + 23 + 5',
      verificationNote: 'Updated total from latest handwritten inventory (15 + 23 + 5 = 43; written next to C020 on add-on sheet, mapped to C022).',
      applications: ['Liquid temperature measurement', 'Outdoor systems', 'Thermal monitoring'],
      operatingVoltage: '3.0–5.5V',
      communicationInterface: '1-Wire digital protocol',
      compatibility: 'Arduino, ESP32, ESP8266 and Raspberry Pi (with pull-up resistor)',
    }
  ),
  entry(
    'C023',
    'TCS3200 Color Sensor Module',
    'Optical Sensors',
    'Rack-OPT',
    1,
    'Programmable color detection sensor that identifies RGB light intensity and converts the detected light information into frequency output.',
    {
      Sensor: 'TCS3200',
      Detection: 'Red, green and blue',
      Output: 'Frequency',
      Scaling: 'Programmable scaling',
      Supply: 'Depends on breakout, commonly 3–5V',
      Application: 'Color sorting and detection',
    },
    {
      applications: ['Color sorting', 'RGB color detection'],
      operatingVoltage: 'Commonly 3–5V (breakout-dependent)',
      communicationInterface: 'Digital frequency output + filter select pins',
      compatibility: 'Arduino and timer/pulse-counting MCUs',
    }
  ),
  entry(
    'C024',
    'MH MQ Gas Sensor Breakout Module',
    'Gas Sensors',
    'Rack-GAS',
    20,
    'Gas sensor breakout board designed to interface an MQ-series sensing element with microcontrollers for gas detection and environmental monitoring.',
    {
      'Sensor family': 'MQ series',
      Output: 'Analog and/or digital, depending on module',
      Sensitivity: 'Adjustable sensitivity on common versions',
      Design: 'Heater-based sensing element',
      Supply: 'Verify actual board',
      'Exact gas detection model': 'VERIFY BEFORE PUBLISHING',
    },
    {
      applications: ['Gas detection', 'Environmental monitoring'],
      communicationInterface: 'Analog and/or digital GPIO',
      compatibility: 'Arduino and ADC-enabled microcontrollers',
    }
  ),
  entry(
    'C031',
    'Capacitive Soil Moisture Sensor V2.0.1',
    'Environmental Sensors',
    'Rack-ENV',
    29,
    'Capacitive soil moisture sensor that estimates soil water content through changes in capacitance, making it useful for smart irrigation and plant monitoring.',
    {
      'Sensor type': 'Capacitive',
      Version: 'V2.0.1',
      Output: 'Analog',
      Supply: 'Commonly 3.3–5.5V',
      Design: 'Corrosion-resistant sensing design',
      Application: 'Soil moisture monitoring',
    },
    {
      applications: ['Smart irrigation', 'Automated plant monitoring'],
      operatingVoltage: 'Commonly 3.3–5.5V',
      communicationInterface: 'Analog output (ADC)',
      compatibility: 'Arduino, ESP32 and ESP8266',
    }
  ),
  entry(
    'C033',
    'GPS/GNSS Ceramic Patch Antenna',
    'Communication and Navigation',
    'Rack-NAV',
    18,
    'Ceramic patch antenna designed to receive satellite navigation signals for GPS/GNSS positioning and location-tracking systems.',
    {
      Type: 'Ceramic patch antenna',
      Application: 'GPS/GNSS signal reception',
      'Common GPS L1 frequency': '1575.42 MHz',
      Requirement: 'Requires compatible GNSS receiver',
      'Connector & type': 'Verify active/passive type and connector on actual antenna',
    },
    {
      applications: ['GPS/GNSS positioning', 'Location-tracking systems'],
      compatibility: 'Requires compatible GNSS receiver module',
    }
  ),
  entry(
    'C037',
    'Ultrasonic Distance Sensor Module (HC-SR04)',
    'Distance Sensors',
    'Rack-DST',
    30,
    'Non-contact distance measurement module that uses ultrasonic sound waves to detect nearby objects and calculate their distance.',
    {
      Model: 'HC-SR04',
      'Operating voltage': '5V',
      'Measurement range': 'Approximately 2–400 cm',
      Frequency: '40 kHz',
      Interface: 'Trigger and Echo',
      Application: 'Obstacle detection and distance measurement',
    },
    {
      verificationStatus: 'provisional_sum',
      quantityBreakdown: '18 + 12',
      verificationNote: 'Provisional combined stock (18 + 12 = 30) — confirm physical count.',
      applications: ['Obstacle detection', 'Non-contact distance measurement', 'Robotics ranging'],
      operatingVoltage: '5V',
      communicationInterface: 'Digital Trigger and Echo pins',
      compatibility: 'Arduino, ESP32 (with level shifting if needed) and standard MCUs',
    }
  ),
  entry(
    'C039',
    'IR Obstacle Avoidance Sensor Module',
    'Optical Sensors',
    'Rack-OPT',
    22,
    'Infrared-based obstacle detection module that detects nearby objects by transmitting and receiving reflected infrared light.',
    {
      'Sensor type': 'Infrared',
      Output: 'Digital',
      Sensitivity: 'Adjustable detection sensitivity on common modules',
      Supply: 'Commonly 3.3–5V',
      Application: 'Robot obstacle avoidance',
    },
    {
      quantityBreakdown: '12 + 9 + 1',
      verificationNote: 'Updated total from latest handwritten inventory (12 + 9 + 1 = 22).',
      applications: ['Robot obstacle avoidance', 'Short-range object sensing'],
      operatingVoltage: 'Commonly 3.3–5V',
      communicationInterface: 'Digital GPIO output',
      compatibility: 'Arduino, ESP32 and robotics platforms',
    }
  ),
  entry(
    'C040',
    'MPU6050 6-Axis Gyroscope and Accelerometer',
    'Motion Sensors',
    'Rack-MOT',
    null,
    'Six-axis motion tracking sensor combining a three-axis accelerometer and a three-axis gyroscope for movement and orientation measurements.',
    {
      Sensor: 'MPU6050',
      Accelerometer: '3-axis',
      Gyroscope: '3-axis',
      Communication: 'I2C',
      'Accelerometer range': '±2g, ±4g, ±8g and ±16g',
      'Gyroscope range': '±250, ±500, ±1000 and ±2000°/s',
      Supply: 'Verify breakout board voltage',
    },
    {
      active: false,
      verificationStatus: 'quantity_missing',
      verificationNote: 'Quantity not specified in source sheet — verify physical stock count before activating.',
      applications: ['Movement measurement', 'Orientation tracking', 'IMU prototypes'],
      communicationInterface: 'I2C',
      compatibility: 'Arduino, ESP32 and I2C-capable boards',
    }
  ),
  entry(
    'C041',
    'GY-61 ADXL335 3-Axis Analog Accelerometer',
    'Motion Sensors',
    'Rack-MOT',
    19,
    'Three-axis analog accelerometer module that measures acceleration and tilt along the X, Y and Z axes.',
    {
      Sensor: 'ADXL335',
      Axes: '3',
      Output: 'Analog',
      'Measurement range': 'Approximately ±3g',
      Supply: 'Sensor IC operates at 1.8–3.6V',
      Application: 'Tilt and movement detection',
    },
    {
      applications: ['Tilt detection', '3-axis acceleration and movement sensing'],
      operatingVoltage: '1.8–3.6V sensor IC (verify module regulator)',
      communicationInterface: 'Analog X, Y, Z outputs (ADC)',
      compatibility: 'Arduino and ADC-equipped microcontrollers',
    }
  ),
  entry(
    'C042',
    'MPU6050 6-Axis Accelerometer and Gyroscope Sensor Module',
    'Motion Sensors',
    'Rack-MOT',
    20,
    'Integrated motion sensor module used for orientation estimation, movement tracking, balancing robots and inertial measurement applications.',
    {
      Sensor: 'MPU6050',
      Accelerometer: '3-axis',
      Gyroscope: '3-axis',
      Communication: 'I2C',
      'Accelerometer range': '±2g to ±16g',
      'Gyroscope range': '±250 to ±2000°/s',
      'Common breakout': 'GY-521',
    },
    {
      applications: ['Orientation estimation', 'Balancing robots', 'Inertial measurement applications'],
      communicationInterface: 'I2C',
      compatibility: 'Arduino, ESP32 and I2C-capable microcontrollers',
    }
  ),
  entry(
    'C043',
    'MQ-Series Gas Sensor Module (Ethanol)',
    'Gas Sensors',
    'Rack-GAS',
    20,
    'Gas sensing module intended for detecting ethanol vapour in air and supporting alcohol-related environmental monitoring experiments.',
    {
      'Sensor family': 'MQ series',
      'Target gas': 'Ethanol vapour',
      Output: 'Analog and/or digital depending on breakout',
      Sensing: 'Heater-based sensing',
      Supply: 'Verify module',
      'Exact MQ model': 'VERIFY BEFORE PUBLISHING',
    },
    {
      applications: ['Ethanol vapour detection', 'Alcohol-related environmental monitoring'],
      communicationInterface: 'Analog and/or digital depending on breakout',
      compatibility: 'Arduino and ADC-enabled controllers',
    }
  ),
  entry(
    'C044',
    'MCP4725 I2C DAC Breakout Module',
    'Analog Interface Modules',
    'Rack-ANA',
    1,
    'Digital-to-analog converter module that converts digital values from a microcontroller into an adjustable analog voltage output.',
    {
      IC: 'MCP4725',
      Resolution: '12-bit',
      Interface: 'I2C',
      Output: 'Analog voltage',
      Supply: '2.7–5.5V',
      Memory: 'Non-volatile EEPROM support',
    },
    {
      applications: ['Waveform generation', 'Adjustable analog reference voltage', 'Audio/control DAC output'],
      operatingVoltage: '2.7–5.5V',
      communicationInterface: 'I2C',
      compatibility: 'Arduino, ESP32 and I2C microcontrollers',
    }
  ),
  entry(
    'C045',
    '16-Bit ADC Module',
    'Analog Interface Modules',
    'Rack-ANA',
    12,
    'Analog-to-digital converter module designed to convert analog sensor signals into digital values with 16-bit resolution.',
    {
      Resolution: '16-bit',
      Input: 'Analog',
      Output: 'Digital',
      Interface: 'Depends on actual module',
      'ADC IC': 'VERIFY BEFORE PUBLISHING',
      Application: 'Precision sensor measurements',
    },
    {
      active: false,
      verificationStatus: 'needs_spec_verification',
      verificationNote: 'Exact 16-bit ADC IC and interface must be verified before publishing.',
      applications: ['Precision analog sensor measurements'],
    }
  ),
  entry(
    'C048',
    'LM35D Analog Temperature Sensor Module',
    'Temperature Sensors',
    'Rack-TMP',
    20,
    'Analog temperature sensing module that produces a voltage proportional to the measured temperature for microcontroller-based monitoring.',
    {
      Sensor: 'LM35D',
      Output: 'Analog voltage',
      'Scale factor': '10 mV/°C',
      'Common LM35D range': '0–100°C',
      Characteristic: 'Low self-heating',
      Interface: 'Analog input',
    },
    {
      applications: ['Microcontroller temperature monitoring', 'Thermal instrumentation'],
      communicationInterface: 'Analog voltage input (10 mV/°C)',
      compatibility: 'Arduino and analog ADC inputs',
    }
  ),
  entry(
    'C049',
    'DHT11 Temperature and Humidity Sensor Module',
    'Environmental Sensors',
    'Rack-ENV',
    19,
    'Digital environmental sensor that measures surrounding temperature and relative humidity for weather stations, indoor monitoring and automation.',
    {
      Sensor: 'DHT11',
      'Temperature range': 'Commonly 0–50°C',
      'Temperature accuracy': 'Approximately ±2°C',
      'Humidity range': 'Commonly 20–80% RH',
      'Humidity accuracy': 'Approximately ±5% RH',
      Interface: 'Single-wire digital protocol',
      Supply: 'Commonly 3.3–5V',
    },
    {
      applications: ['Weather stations', 'Indoor environmental monitoring', 'Climate automation'],
      operatingVoltage: 'Commonly 3.3–5V',
      communicationInterface: 'Single-wire digital protocol',
      compatibility: 'Arduino, ESP32, ESP8266 and DHT libraries',
    }
  ),
  entry(
    'C050',
    'TCS3200 Color Sensor Module',
    'Optical Sensors',
    'Rack-OPT',
    2,
    'Optical color sensing module that measures red, green and blue light intensity and generates frequency-based output for color identification.',
    {
      Sensor: 'TCS3200',
      Detection: 'RGB detection',
      Output: 'Frequency output',
      Scaling: 'Programmable frequency scaling',
      Application: 'Color recognition and sorting',
      Supply: 'Verify breakout',
    },
    {
      verificationStatus: 'pending_confirmation',
      verificationNote: 'Additional TCS3200 entry (2 units) — confirm whether separate variant/box from C023 (1 unit) or consolidate.',
      applications: ['Color recognition', 'Automated sorting systems'],
      communicationInterface: 'Frequency output + digital control pins',
      compatibility: 'Arduino and frequency-measuring microcontrollers',
    }
  ),
  entry(
    'C052',
    'OV7670 VGA CMOS Camera Module',
    'Camera and Vision Modules',
    'Rack-CAM',
    11,
    'Compact CMOS camera module used for image acquisition and basic computer vision experiments with compatible microcontrollers and embedded platforms.',
    {
      Sensor: 'OV7670',
      'Maximum resolution': '640 × 480 VGA',
      Output: '8-bit parallel data',
      Configuration: 'SCCB-compatible interface',
      'Image formats': 'Supported formats depend on configuration',
      'Supply and logic': 'Verify breakout board',
    },
    {
      applications: ['Image acquisition', 'Basic computer vision experiments'],
      communicationInterface: '8-bit parallel data + SCCB configuration interface',
      compatibility: 'Compatible microcontrollers and FPGA/embedded vision platforms',
    }
  ),
  entry(
    'C053',
    'Raindrop Detection Sensor Module',
    'Environmental Sensors',
    'Rack-ENV',
    20,
    'Water detection module that senses the presence of raindrops or moisture on its sensing surface for weather monitoring and automatic rain detection systems.',
    {
      Sensor: 'Raindrop detection plate',
      Output: 'Analog and digital on common breakout boards',
      Sensitivity: 'Adjustable sensitivity on common boards',
      Application: 'Rain detection and weather automation',
      Supply: 'Verify module',
    },
    {
      applications: ['Weather monitoring', 'Automatic rain detection systems'],
      communicationInterface: 'Analog and digital GPIO (common breakout boards)',
      compatibility: 'Arduino, ESP32 and 5V/3.3V controllers',
    }
  ),
  entry(
    'C054',
    'Resistive Flex Sensor (2.2 Inch)',
    'Motion Sensors',
    'Rack-MOT',
    10,
    'Flexible resistive sensor whose electrical resistance changes when bent, allowing measurement of bending movement in robotics and wearable electronics.',
    {
      Type: 'Resistive flex sensor',
      Length: '2.2 inches',
      Output: 'Variable resistance',
      Interface: 'Analog voltage divider circuit',
      Application: 'Bend and gesture detection',
      'Resistance range': 'Verify actual sensor',
    },
    {
      applications: ['Bend measurement', 'Robotic hands and gesture detection', 'Wearable electronics'],
      communicationInterface: 'Analog via voltage divider circuit',
      compatibility: 'Any microcontroller with an analog ADC input',
    }
  ),

  // COMMUNICATION MODULES (RF & NFC)
  entry(
    'C034',
    '433 MHz Radio Telemetry Module',
    'Wireless Communication',
    'Rack-WLS',
    4,
    'Radio telemetry module designed for wireless data transmission between embedded devices and remote systems using the 433 MHz frequency band.',
    {
      Frequency: '433 MHz',
      Communication: 'RF telemetry',
      Application: 'Wireless data transmission',
      Interface: 'Verify UART or other interface',
      Range: 'Depends on antenna, power and environment',
      'Modulation and data rate': 'Verify model',
    },
    {
      applications: ['Wireless data transmission', 'Embedded telemetry links'],
      communicationInterface: 'Verify UART or RF interface',
    }
  ),
  entry(
    'C035',
    '433 MHz 500mW Radio Telemetry Module',
    'Wireless Communication',
    'Rack-WLS',
    6,
    'Higher-power 433 MHz telemetry radio designed for wireless communication between embedded systems over longer distances, depending on the antenna and operating environment.',
    {
      Frequency: '433 MHz',
      'Listed transmitter power': '500mW',
      Communication: 'Wireless telemetry',
      Antenna: 'Compatible 433 MHz antenna',
      Interface: 'Verify actual module',
      Range: 'Depends on installation and environmental conditions',
    },
    {
      applications: ['Longer-distance wireless telemetry', 'UAV / rover ground links'],
      communicationInterface: 'Verify actual module interface',
    }
  ),
  entry(
    'C036',
    'PN532 NFC Module V3',
    'Wireless Communication',
    'Rack-WLS',
    18,
    'Near-field communication module used for contactless card reading, NFC tag communication and short-range identification applications.',
    {
      Controller: 'PN532',
      Frequency: '13.56 MHz',
      Communication: 'NFC',
      Interfaces: 'I2C, SPI and UART depending on configuration',
      'Common compatibility': 'ISO/IEC 14443 Type A/B',
      Application: 'RFID/NFC identification',
    },
    {
      active: false,
      verificationStatus: 'pending_confirmation',
      verificationNote: 'Original sheet contains crossed-out text — confirm physical module name and quantity (18) before activating.',
      applications: ['Contactless card reading', 'NFC tag communication', 'RFID/NFC identification'],
      communicationInterface: 'I2C, SPI or UART (configurable)',
      compatibility: 'ISO/IEC 14443 Type A/B tags and Arduino/ESP32',
    }
  ),

  // ADDITIONAL INTERFACE AND SOUND MODULES
  entry(
    'C038',
    'PCF8574 I2C I/O Expander',
    'Interface Modules',
    'Rack-INT',
    10,
    'I2C-based input/output expansion module that allows microcontrollers to control additional digital input and output pins using only two communication lines.',
    {
      IC: 'PCF8574',
      'I/O': '8-bit',
      Interface: 'I2C',
      Supply: 'Commonly 2.5–6V',
      Address: 'Hardware-configurable address pins',
      Application: 'GPIO expansion',
    },
    {
      verificationNote: 'Confirmed total = 10 units (deduplicated from handwritten add-on C059 back into existing C038).',
      applications: ['Microcontroller GPIO pin expansion'],
      operatingVoltage: 'Commonly 2.5–6V',
      communicationInterface: 'I2C',
      compatibility: 'Arduino, ESP32, ESP8266 and Raspberry Pi',
    }
  ),
  entry(
    'C047',
    'PCB-Mount Electronic Buzzer',
    'Sound and Alert Modules',
    'Rack-SND',
    40,
    'Compact electronic sound-producing component designed for audible alerts, warning signals and status notifications in embedded circuits.',
    {
      Component: 'PCB-mount buzzer',
      Type: 'Verify active or passive',
      Mounting: 'PCB',
      Drive: 'Depends on buzzer type',
      Application: 'Alerts and notifications',
      'Voltage and frequency': 'Verify actual component',
    },
    {
      applications: ['Audible alerts', 'Warning signals', 'Status notifications'],
    }
  ),
  entry(
    'C051',
    'Tactile Push Button Switches',
    'Input Components',
    'Rack-INP',
    1,
    'Momentary mechanical push-button switch used to provide manual input, reset signals and user interaction in electronic circuits.',
    {
      Type: 'Tactile momentary switch',
      Operation: 'Normally open on common versions',
      Mounting: 'PCB through-hole or SMD, depending on model',
      Contact: 'Momentary',
      Application: 'User input and control',
      Dimensions: 'Verify physical switch',
    },
    {
      active: false,
      verificationStatus: 'needs_unit_verification',
      verificationNote: 'Confirm whether quantity (1) represents one individual switch or one packet before activating.',
      applications: ['Manual input', 'Reset signals', 'User control interfaces'],
    }
  ),

  // NEWLY IDENTIFIED COMPONENTS (C057-C062) & CONFLICT-STAGED ENTRIES (C063)
  entry(
    'C057',
    'Dual-Shaft DC Geared TT Motor',
    'Motors and Actuators',
    'Rack-MTR',
    null,
    'A compact geared DC motor featuring dual-sided output shafts, designed for robotic vehicles, small drive systems and educational robotics projects. The integrated reduction gearbox provides reduced speed and increased torque for controlled movement.',
    {
      'Motor type': 'Brushed DC',
      Gearbox: 'Reduction gearbox',
      Shaft: 'Dual-sided output',
      Direction: 'Reversible',
      'Operating voltage': 'Verify actual variant',
      RPM: 'Verify actual variant',
      Torque: 'Verify actual variant',
    },
    {
      active: false,
      verificationStatus: 'quantity_missing',
      quantityBreakdown: '100 + 100 + [crossed out] + 8 + 1',
      verificationNote: 'Quantity pending verification — handwritten sheet records "100+100+[crossed out]+8+1". Confirm physical count before activating.',
      applications: ['Robot cars', 'Mobile robotics', 'Small automation systems', 'Educational projects'],
      compatibility: 'L298N / dual H-bridge motor drivers and standard TT robot wheels',
    }
  ),
  entry(
    'C058',
    'Force Sensitive Resistor (FSR)',
    'Sensors',
    'Rack-SEN',
    20,
    'A pressure-sensitive resistive sensor that changes its electrical resistance according to the amount of force applied to its sensing surface. Useful for pressure detection, touch-sensitive applications and interactive electronic systems.',
    {
      'Sensor type': 'Resistive force sensor',
      Output: 'Variable resistance',
      Interface: 'Analog voltage divider',
      'Sensing mechanism': 'Force-dependent resistance',
      'Force range': 'Verify actual model',
    },
    {
      applications: ['Pressure detection', 'Touch interfaces', 'Robotics', 'Smart seating systems', 'Force measurement projects'],
      outputType: 'Variable resistance (analog voltage divider)',
      communicationInterface: 'Analog input via voltage divider resistor',
      compatibility: 'Arduino, ESP32, ESP8266 and ADC-capable microcontrollers',
    }
  ),
  entry(
    'C059',
    'Heartbeat Pulse Sensor Module',
    'Biomedical Sensors',
    'Rack-BIO',
    17,
    'An optical pulse sensing module designed to detect changes in blood flow and generate signals corresponding to heartbeats. Suitable for educational biomedical projects and wearable monitoring prototypes.',
    {
      'Sensor type': 'Optical pulse sensor',
      Output: 'Analog or digital, depending on model',
      Interface: 'Microcontroller-compatible',
      Measurement: 'Pulse signal',
      'Exact model': 'Verify actual module',
    },
    {
      quantityBreakdown: '12 + 5',
      verificationNote: 'Assigned C059 (12 + 5 = 17) after PCF8574 (sheet C059) was consolidated to existing C038. Verify exact module variant.',
      applications: ['Heartbeat monitoring prototypes', 'Wearable electronics', 'Biomedical educational projects', 'Health-monitoring demonstrations'],
      outputType: 'Optical pulse signal (analog or digital)',
      communicationInterface: 'Analog / Digital GPIO (model-dependent)',
      compatibility: 'Arduino, ESP32 and 3.3V/5V microcontrollers',
    }
  ),
  entry(
    'C060',
    'GY-906 Infrared Temperature Sensor (MLX90614)',
    'Temperature Sensors',
    'Rack-TMP',
    9,
    'A non-contact infrared temperature measurement module that detects surface temperature without requiring physical contact. Suitable for thermal monitoring, embedded systems and contactless temperature measurement applications.',
    {
      Sensor: 'MLX90614',
      Measurement: 'Infrared temperature',
      Interface: 'SMBus/I2C-compatible',
      Output: 'Digital',
      'Measurement type': 'Non-contact',
      'Supply voltage': 'Verify breakout board',
    },
    {
      verificationNote: 'Assigned C060 (9 units) sequentially after C059 shift (written C061 on handwritten sheet). Verify breakout supply regulator.',
      applications: ['Contactless temperature measurement', 'Thermal monitoring', 'Embedded systems', 'Automation projects'],
      outputType: 'Digital (17-bit ADC / I2C)',
      communicationInterface: 'SMBus / I2C-compatible',
      compatibility: 'Arduino, ESP32, ESP8266 and Raspberry Pi',
    }
  ),
  entry(
    'C061',
    'Vibration Sensor Module',
    'Motion Sensors',
    'Rack-MOT',
    13,
    'A sensor module designed to detect mechanical vibrations, movement and impact. Integrates cleanly into security systems, equipment monitoring applications and embedded automation projects.',
    {
      'Sensor type': 'Vibration detection',
      Output: 'Digital or analog, depending on model',
      Interface: 'Microcontroller-compatible',
      Detection: 'Vibration and impact',
      'Exact model': 'Verify actual board',
    },
    {
      verificationNote: 'Assigned C061 (13 units) sequentially (written C062 on handwritten sheet). Verify exact onboard comparator/sensor model.',
      applications: ['Vibration detection', 'Equipment monitoring', 'Security systems', 'Robotics', 'Impact detection'],
      outputType: 'Digital threshold or analog (board-dependent)',
      communicationInterface: 'Digital / Analog GPIO',
      compatibility: 'Arduino, ESP32, ESP8266 and digital/ADC microcontrollers',
    }
  ),
  entry(
    'C062',
    '4-Channel 5V Relay Module',
    'Motor and Power Control',
    'Rack-MTR',
    15,
    'A four-channel relay switching board that allows a microcontroller to independently control multiple electrical loads for automation, electrical switching and embedded control systems.',
    {
      'Number of channels': '4',
      'Relay coil voltage': '5V',
      Terminals: 'COM, NO and NC',
      Control: 'Digital inputs',
      'Trigger logic': 'Verify actual module',
      'Load rating': 'Verify physical relay markings',
    },
    {
      applications: ['Home automation', 'Electrical load switching', 'Embedded control systems', 'Robotics', 'Industrial automation prototypes'],
      operatingVoltage: '5V coil',
      outputType: '4x Isolated Relay Contacts (COM, NO, NC)',
      communicationInterface: '4-Channel Digital GPIO trigger',
      compatibility: 'Arduino, ESP32 (with 5V coil supply) and 5V logic controllers',
    }
  ),
  entry(
    'C063',
    'HC-SR501 PIR Motion Sensor Module',
    'Motion Sensors',
    'Rack-MOT',
    30,
    'Passive infrared (PIR) motion detection sensor module designed to sense human or warm-body movement across a wide detection cone for security alarms, lighting automation and smart systems.',
    {
      Model: 'HC-SR501 (confirm exact PIR variant)',
      'Sensor type': 'Passive Infrared (PIR)',
      Output: 'Digital pulse trigger',
      Adjustments: 'Onboard sensitivity and time delay trimmers on standard boards',
      'Supply voltage': 'Commonly 4.5–20V (verify board)',
      Application: 'Motion-triggered automation and security',
    },
    {
      verificationStatus: 'pending_confirmation',
      quantityBreakdown: '6 + 24',
      verificationNote: 'ID conflict staged at C063: handwritten sheet wrote C021 (6+24 = 30), but C021 is already established for Arduino Nano R3 Board (30 units). Confirm final ID.',
      applications: ['Motion-activated lighting', 'Intrusion & security alarms', 'Smart room automation'],
      operatingVoltage: 'Commonly 4.5–20V (5V typical)',
      outputType: 'Digital High/Low TTL trigger',
      communicationInterface: 'Single-pin Digital GPIO output',
      compatibility: 'Arduino, ESP32, ESP8266 and Raspberry Pi',
    }
  ),
];

export const MASTER_INVENTORY_BY_ID: Record<string, MasterInventoryItem> = Object.fromEntries(
  MASTER_INVENTORY.map((item) => [item.id, item])
);
