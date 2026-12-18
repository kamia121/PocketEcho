# Script Name: pe_metrics_utils.R
# Author: Kurt Hu (kuhu@mcw.edu)
# Date: 2026-12-18
# Description: Agreement, classification and quality-flag metrics with patient-cluster bootstrap CIs.
#
# Assumes load_libraries.R has been sourced by the calling script

#' Lin's concordance correlation coefficient.
#'
#' @param x Numeric vector (test).
#' @param y Numeric vector (reference).
#' @return Scalar CCC.
lin_ccc <- function(x, y) {
  2 * stats::cov(x, y) / (stats::var(x) + stats::var(y) + (mean(x) - mean(y))^2)
}

#' Point estimates of agreement between a test and a reference.
#'
#' @param x Test values.
#' @param y Reference values.
#' @return Named numeric vector: bias, SD, limits of agreement, MAE, RMSE, Pearson r, CCC.
agreement_point <- function(x, y) {
  d <- x - y
  c(bias = mean(d), sd = stats::sd(d), loa_low = mean(d) - 1.96 * stats::sd(d),
    loa_high = mean(d) + 1.96 * stats::sd(d), mae = mean(abs(d)),
    rmse = sqrt(mean(d^2)), r = stats::cor(x, y), ccc = lin_ccc(x, y))
}

#' Agreement with percentile CIs from a bootstrap that resamples patients.
#'
#' @param data Tibble with columns given by x, y and patient_id.
#' @param x Name of the test column.
#' @param y Name of the reference column.
#' @param n_boot Bootstrap replicates.
#' @param seed Integer seed.
#' @return Tibble with metric, estimate, lower and upper bounds, and n.
agreement_table <- function(data, x, y, n_boot, seed) {
  data <- dplyr::filter(data, is.finite(.data[[x]]), is.finite(.data[[y]]))
  est <- agreement_point(data[[x]], data[[y]])
  ids <- unique(data$patient_id)
  rows <- split(seq_len(nrow(data)), data$patient_id)
  set.seed(seed)
  boot <- replicate(n_boot, {
    take <- unlist(rows[sample(as.character(ids), replace = TRUE)], use.names = FALSE)
    agreement_point(data[[x]][take], data[[y]][take])
  })
  tibble::tibble(
    metric = names(est), estimate = unname(est),
    lower = apply(boot, 1, stats::quantile, 0.025, na.rm = TRUE),
    upper = apply(boot, 1, stats::quantile, 0.975, na.rm = TRUE),
    n_clips = nrow(data), n_patients = length(ids)
  )
}

#' Limits of agreement for repeated clips per patient from a random-intercept model.
#'
#' @param data Tibble with diff and patient_id.
#' @return Tibble with bias, between- and within-patient SD and limits of agreement.
mixed_loa <- function(data) {
  data <- dplyr::filter(data, is.finite(diff))
  fit <- lme4::lmer(diff ~ 1 + (1 | patient_id), data = data, REML = TRUE)
  vc <- as.data.frame(lme4::VarCorr(fit))
  total_sd <- sqrt(sum(vc$vcov))
  bias <- unname(lme4::fixef(fit)[1])
  tibble::tibble(bias = bias, sd_between = sqrt(vc$vcov[1]), sd_within = sqrt(vc$vcov[2]),
                 loa_low = bias - 1.96 * total_sd, loa_high = bias + 1.96 * total_sd)
}

#' Sensitivity, specificity and AUC for detecting reduced EF.
#'
#' @param data Tibble with app_ef and ref_ef.
#' @param cutoffs Reference EF thresholds (percent).
#' @return Tibble, one row per cutoff.
classification_table <- function(data, cutoffs) {
  data <- dplyr::filter(data, is.finite(app_ef))
  purrr::map_dfr(cutoffs, function(cut) {
    truth <- data$ref_ef < cut
    call <- data$app_ef < cut
    roc <- pROC::roc(truth, data$app_ef, direction = ">", quiet = TRUE)
    ci <- pROC::ci.auc(roc)
    tibble::tibble(
      cutoff = cut, n = nrow(data), positives = sum(truth),
      sensitivity = mean(call[truth]), specificity = mean(!call[!truth]),
      ppv = mean(truth[call]), npv = mean(!truth[!call]),
      auc = as.numeric(ci[2]), auc_low = as.numeric(ci[1]), auc_high = as.numeric(ci[3])
    )
  })
}

#' Error by the app's quality grade, and how well red flags pick out large errors.
#'
#' @param data Joined tibble.
#' @param large_error Absolute error, in EF points, that counts as large.
#' @return List with a by-grade summary and the red-flag discrimination.
flag_performance <- function(data, large_error) {
  scored <- dplyr::filter(data, is.finite(app_ef))
  by_grade <- scored |>
    dplyr::group_by(grade) |>
    dplyr::summarise(n = dplyr::n(), mae = mean(abs_err), median_abs_err = stats::median(abs_err),
                     share_large = mean(abs_err > large_error), .groups = "drop")
  large <- scored$abs_err > large_error
  red <- scored$grade == "red"
  list(
    by_grade = by_grade,
    red_flag = tibble::tibble(
      large_error = large_error, n = nrow(scored), n_large = sum(large),
      sensitivity = mean(red[large]), specificity = mean(!red[!large]),
      share_large_if_red = mean(large[red]), share_large_if_not_red = mean(large[!red])
    )
  )
}

#' Count clips by outcome so failures stay visible.
#'
#' @param data Joined tibble.
#' @return Tibble of counts.
yield_table <- function(data) {
  data |>
    dplyr::summarise(
      clips = dplyr::n(), patients = dplyr::n_distinct(patient_id),
      # Count no_ef before harness_error is overwritten by its own summary.
      no_ef = sum(is.na(harness_error) & !has_ef),
      harness_error = sum(!is.na(harness_error)),
      implausible_ef = sum(implausible_ef),
      with_ef = sum(has_ef), green = sum(grade == "green"), yellow = sum(grade == "yellow"),
      red = sum(grade == "red"), screened_available = sum(is.finite(screened_ef))
    )
}
