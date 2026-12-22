import { Image } from 'react-native';

// DayHelper's mark, drawn from scripts/icon.svg. It always sits beside the name, so a screen
// reader skips it.
export default function BrandMark({ size }: { size: number }) {
  return (
    <Image
      source={require('../../assets/logo.png')}
      style={{ width: size, height: size }}
      accessible={false}
      testID="brand-mark"
    />
  );
}
