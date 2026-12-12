//! Advanced Perceptual Contrast Algorithm (APCA-W3 0.0.98G-4g) implementation.

use crate::oklch::RgbColor;

/// Calculate signed perceptual Lc contrast score using official APCA-W3 constants.
/// Positive Lc indicates dark text on light background; negative Lc indicates light text on dark background.
pub fn calculate_apca(text_hex: &str, bg_hex: &str) -> Result<f64, &'static str> {
    let txt = RgbColor::from_hex(text_hex)?;
    let bg = RgbColor::from_hex(bg_hex)?;

    let mut y_txt = luminance_apca(&txt);
    let mut y_bg = luminance_apca(&bg);

    let blk_thrs = 0.022;
    let blk_clmp = 1.414;
    if y_txt < blk_thrs {
        y_txt += (blk_thrs - y_txt).powf(blk_clmp);
    }
    if y_bg < blk_thrs {
        y_bg += (blk_thrs - y_bg).powf(blk_clmp);
    }

    if (y_bg - y_txt).abs() < 0.0005 {
        return Ok(0.0);
    }

    let lo_clip = 0.1;
    let lc = if y_bg > y_txt {
        let sapc = (y_bg.powf(0.56) - y_txt.powf(0.57)) * 1.14;
        if sapc < lo_clip {
            0.0
        } else {
            (sapc - 0.027) * 100.0
        }
    } else {
        let sapc = (y_bg.powf(0.65) - y_txt.powf(0.62)) * 1.14;
        if sapc > -lo_clip {
            0.0
        } else {
            (sapc + 0.027) * 100.0
        }
    };

    Ok((lc * 10.0).round() / 10.0)
}

fn luminance_apca(rgb: &RgbColor) -> f64 {
    let r = (rgb.r as f64 / 255.0).powf(2.4);
    let g = (rgb.g as f64 / 255.0).powf(2.4);
    let b = (rgb.b as f64 / 255.0).powf(2.4);
    0.2126729 * r + 0.7151522 * g + 0.0721750 * b
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn black_on_white_and_polarity() {
        let lc_bow = calculate_apca("#000000", "#FFFFFF").expect("valid hex");
        assert!((lc_bow - 106.0).abs() <= 0.5);

        let lc_wob = calculate_apca("#FFFFFF", "#000000").expect("valid hex");
        assert!((lc_wob + 107.9).abs() <= 0.5);
    }

    #[test]
    fn invalid_hex_returns_error() {
        assert!(calculate_apca("#ZZZZZZ", "#FFFFFF").is_err());
    }
}
